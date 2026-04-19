import { useEffect, useRef, useState } from 'react';
import { useChatStore } from '@/stores/chatStore';
import { useAuth } from '@/hooks/useAuth';
import { useConversations } from '@/hooks/useConversations';
import { useCustomGPTs } from '@/hooks/useCustomGPTs';
import { useMessages } from '@/hooks/useMessages';
import { useLocalAI } from '@/hooks/useLocalAI';
import { ChatMessage } from '@/components/chat/ChatMessage';
import { ChatInput, AttachedFile } from '@/components/chat/ChatInput';
import { EmptyState } from '@/components/chat/EmptyState';
import {
  createConversation,
  saveMessage,
  updateConversationTitle,
  streamChat,
  uploadChatFile,
  readFileContent,
  resolveLatestFiles,
  detectRevision,
  ConversationFile,
} from '@/lib/chat';


import { toast } from 'sonner';

// 메시지 ID → 첨부 파일 맵
type FileMap = Record<string, ConversationFile[]>;

export function ChatPage() {
  const { user } = useAuth();
  const {
    currentConversationId,
    messages,
    streamingMessage,
    isStreaming,
    currentGPT,
    conversations,
    setCurrentConversation,
    addMessage,
    setStreamingMessage,
    setIsStreaming,
    addConversation,
    updateConversation,
  } = useChatStore();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [messageFiles, setMessageFiles] = useState<FileMap>({});

  // 로컬 AI
  const localAI = useLocalAI();
  const [localAIActive, setLocalAIActive] = useState(false);

  useConversations(user?.id);
  useCustomGPTs(user?.id);
  useMessages(currentConversationId);

  useEffect(() => {
    localAI.refreshSavedModels();
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingMessage]);

  const handleToggleLocalAI = () => {
    if (!localAIActive) {
      setLocalAIActive(true);
      if (localAI.status === 'idle' || localAI.status === 'error') {
        localAI.loadModel();
      }
    } else {
      setLocalAIActive(false);
    }
  };

  const handleSend = async (content: string, attachments?: AttachedFile[]) => {
    if (!user) return;

    try {
      let conversationId = currentConversationId;
      let systemPrompt = currentGPT?.system_prompt;
      let instructions = currentGPT?.instructions;

      if (conversationId && !currentGPT) {
        const conv = conversations.find(c => c.id === conversationId);
        if (conv) {
          systemPrompt = conv.system_prompt;
          instructions = conv.instructions;
        }
      }

      if (!conversationId) {
        const title = content.slice(0, 50) || (attachments?.[0]?.file.name ?? 'New Chat');
        const newConv = await createConversation(
          user.id,
          title,
          currentGPT?.id,
          systemPrompt,
          instructions
        );
        conversationId = newConv.id;
        addConversation(newConv);
        setCurrentConversation(conversationId);
      }

      // ──── 파일 업로드 ────
      const uploadedFiles: ConversationFile[] = [];
      const fileContexts: { name: string; content: string; isRevised?: boolean }[] = [];

      if (attachments && attachments.length > 0) {
        for (const att of attachments) {
          try {
            const saved = await uploadChatFile(user.id, conversationId, att.file);
            uploadedFiles.push(saved);

            // 텍스트 파일이면 내용 읽어서 AI 맥락 주입
            const text = await readFileContent(att.file);
            if (text) {
              const { isRevised } = detectRevision(att.file.name);
              fileContexts.push({
                name: att.file.name,
                content: text,
                isRevised,
              });
            }
          } catch (e) {
            console.error('파일 업로드 실패:', e);
            toast.error(`${att.file.name} 업로드 실패`);
          }
        }

        // 수정본 파일을 최상단으로 정렬 (최신 버전 우선)
        fileContexts.sort((a, b) => {
          if (a.isRevised && !b.isRevised) return -1;
          if (!a.isRevised && b.isRevised) return 1;
          return 0;
        });
      }

      // 이전에 이 대화에 올라온 모든 파일 중 최신 버전만 가져와 맥락 보완
      // (현재 메시지에서 올린 파일이 없어도 과거 파일 참조 가능)
      // → 이미 fileContexts에 있는 파일은 중복 제외

      // 메시지 저장 (파일 이름 목록을 content에 추가)
      const fileNote = uploadedFiles.length > 0
        ? `\n\n[첨부 파일: ${uploadedFiles.map(f => f.file_name).join(', ')}]`
        : '';
      const userMessage = await saveMessage(conversationId, 'user', content + fileNote);
      addMessage(userMessage);

      // 메시지 ID에 파일 매핑 저장
      if (uploadedFiles.length > 0) {
        setMessageFiles(prev => ({ ...prev, [userMessage.id]: uploadedFiles }));
      }

      setIsStreaming(true);
      setStreamingMessage('');

      const chatMessages = [...messages, userMessage];

      // ────── 로컬 AI 경로 ──────
      if (localAIActive) {
        if (localAI.status !== 'ready') {
          toast.error('로컬 AI가 아직 로드되지 않았습니다. 잠시 후 다시 시도하세요.');
          setIsStreaming(false);
          return;
        }

        const combined = [
          systemPrompt ? `${systemPrompt}` : '',
          instructions ? `추가 지침: ${instructions}` : '',
          fileContexts.length > 0
            ? '[쳊부 파일 - 수정본이 있으면 최우선 적용]\n' +
              fileContexts.map(f => {
                const label = (f as any).isRevised ? `[수정본-최우선] ${f.name}` : `[파일] ${f.name}`;
                return `${label}\n${f.content}`;
              }).join('\n\n')
            : '',
        ].filter(Boolean).join('\n\n');

        let streamedText = '';
        const finalResponse = await localAI.generate(
          chatMessages.map(m => ({ role: m.role, content: m.content })),
          combined,
          (token) => {
            streamedText += token;
            setStreamingMessage(streamedText);
          },
          (translationMsg) => {
            setStreamingMessage(translationMsg);
          }
        );

        const resultText = finalResponse || streamedText;

        if (resultText) {
          const assistantMessage = await saveMessage(conversationId, 'assistant', resultText);
          addMessage(assistantMessage);
          if (messages.length === 0) {
            const title = content.slice(0, 50);
            await updateConversationTitle(conversationId, title);
            updateConversation(conversationId, { title });
          }
        }

        setStreamingMessage('');
        setIsStreaming(false);
        return;
      }

      // ────── 클라우드 AI 경로 ──────
      const stream = await streamChat(chatMessages, systemPrompt, instructions, fileContexts);
      const reader = stream.getReader();
      const decoder = new TextDecoder();

      let fullResponse = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;

            try {
              const parsed = JSON.parse(data);
              const content = parsed.choices?.[0]?.delta?.content;
              if (content) {
                fullResponse += content;
                setStreamingMessage(fullResponse);
              }
            } catch (e) {
              console.error('Failed to parse SSE data:', e);
            }
          }
        }
      }

      if (fullResponse) {
        const assistantMessage = await saveMessage(conversationId, 'assistant', fullResponse);
        addMessage(assistantMessage);

        if (messages.length === 0) {
          const title = content.slice(0, 50);
          await updateConversationTitle(conversationId, title);
          updateConversation(conversationId, { title });
        }
      }

      setStreamingMessage('');
      setIsStreaming(false);
    } catch (error) {
      console.error('Failed to send message:', error);
      toast.error('메시지 전송에 실패했습니다');
      setIsStreaming(false);
      setStreamingMessage('');
    }
  };

  const showEmpty = !currentConversationId && messages.length === 0;

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden">
      {currentGPT && (
        <div className="bg-gradient-to-r from-purple-500/20 to-pink-500/20 border-b border-white/10 px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
              {currentGPT.avatar_url ? (
                <img
                  src={currentGPT.avatar_url}
                  alt={currentGPT.name}
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <span className="text-white text-sm font-bold">{currentGPT.name[0]}</span>
              )}
            </div>
            <div>
              <div className="text-white font-medium">{currentGPT.name}</div>
              {currentGPT.description && (
                <div className="text-white/60 text-sm">{currentGPT.description}</div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {showEmpty ? (
          <EmptyState />
        ) : (
          <div className="pb-4">
            {messages.map((message) => (
              <ChatMessage
                key={message.id}
                message={message}
                attachedFiles={messageFiles[message.id]}
              />
            ))}
            {streamingMessage && (
              <ChatMessage
                message={{
                  id: 'streaming',
                  conversation_id: currentConversationId!,
                  role: 'assistant',
                  content: streamingMessage,
                  created_at: new Date().toISOString(),
                }}
                isStreaming={true}
              />
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      <ChatInput
        onSend={handleSend}
        disabled={isStreaming}
        localAIStatus={localAI.status}
        localAIActive={localAIActive}
        localAIProgress={localAI.progress}
        localAIProgressLabel={localAI.progressLabel}
        savedModels={localAI.savedModels}
        onToggleLocalAI={handleToggleLocalAI}
        onLocalAILoad={localAI.loadModel}
        onLocalAIUpload={localAI.uploadModel}
        onLocalAIDelete={localAI.deleteModel}
      />
    </div>
  );
}
