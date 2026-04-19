import { supabase } from './supabase';
import { Message, CustomGPT } from '@/types';

// ========== 파일 업로드 ==========

export interface ConversationFile {
  id: string;
  conversation_id: string;
  file_name: string;
  file_url: string;
  file_size: number;
  mime_type: string | null;
  created_at: string;
  is_revised: boolean;
  base_file_name: string | null;
  supersedes_id: string | null;
  storage_folder: string;
}

// 수정본 파일명인지 감지 (파일명 기준)
export function detectRevision(fileName: string): { isRevised: boolean; baseName: string } {
  // 수정본 패턴 제거하여 기본 파일명 추출
  const revisionPattern = /(수정본|수정판|개정판|업데이트|updated|revised|_v\d+|\(v\d+\)|\s+v\d+)(\.[^.]+)?$/i;
  const cleaned = fileName.replace(revisionPattern, (match, p1, ext) => ext || '');
  const isRevised = /수정본|수정판|개정판|업데이트|updated|revised|_v\d+|\(v\d+\)|\s+v\d+/i.test(fileName);
  return { isRevised, baseName: cleaned || fileName };
}

export async function uploadChatFile(
  userId: string,
  conversationId: string,
  file: File
): Promise<ConversationFile> {
  const { isRevised, baseName } = detectRevision(file.name);
  const folder = isRevised ? 'revisions' : 'originals';
  const path = `${userId}/${conversationId}/${folder}/${Date.now()}_${file.name}`;

  const { error: uploadError } = await supabase.storage
    .from('chat-files')
    .upload(path, file, { contentType: file.type, upsert: false });

  if (uploadError) throw uploadError;

  const { data: urlData } = supabase.storage.from('chat-files').getPublicUrl(path);

  // 수정본이면 같은 대화에서 동일 기본 파일명의 이전 파일 찾기
  let supersedesId: string | null = null;
  if (isRevised) {
    const { data: prev } = await supabase
      .from('conversation_files')
      .select('id')
      .eq('conversation_id', conversationId)
      .eq('base_file_name', baseName)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (prev) supersedesId = prev.id;
  }

  const { data, error } = await supabase
    .from('conversation_files')
    .insert({
      conversation_id: conversationId,
      file_name: file.name,
      file_url: urlData.publicUrl,
      file_size: file.size,
      mime_type: file.type || null,
      is_revised: isRevised,
      base_file_name: baseName,
      supersedes_id: supersedesId,
      storage_folder: folder,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

// 대화의 파일 목록에서 최신 버전만 반환 (수정본이 있으면 원본 숨김)
export function resolveLatestFiles(files: ConversationFile[]): ConversationFile[] {
  // supersedes_id로 대체된 파일 ID 집합
  const supersededIds = new Set(files.filter(f => f.supersedes_id).map(f => f.supersedes_id!));
  return files.filter(f => !supersededIds.has(f.id));
}

export async function fetchConversationFiles(conversationId: string): Promise<ConversationFile[]> {
  const { data, error } = await supabase
    .from('conversation_files')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function deleteConversationFile(fileId: string, filePath: string): Promise<void> {
  await supabase.storage.from('chat-files').remove([filePath]);
  const { error } = await supabase.from('conversation_files').delete().eq('id', fileId);
  if (error) throw error;
}

// 텍스트 파일 내용 읽기 (AI 맥락 주입용)
export async function readFileContent(file: File): Promise<string | null> {
  const textTypes = [
    'text/plain', 'text/markdown', 'application/json', 'text/csv',
  ];
  if (textTypes.includes(file.type) || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file, 'utf-8');
    });
  }
  return null;
}

export async function createConversation(
  userId: string,
  title: string = 'New Chat',
  customGptId?: string,
  systemPrompt?: string,
  instructions?: string
) {
  const { data, error } = await supabase
    .from('conversations')
    .insert({
      user_id: userId,
      title,
      custom_gpt_id: customGptId || null,
      system_prompt: systemPrompt || '',
      instructions: instructions || '',
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function saveMessage(conversationId: string, role: 'user' | 'assistant', content: string) {
  const { data, error } = await supabase
    .from('messages')
    .insert({ conversation_id: conversationId, role, content })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateConversationTitle(conversationId: string, title: string) {
  const { error } = await supabase
    .from('conversations')
    .update({ title, updated_at: new Date().toISOString() })
    .eq('id', conversationId);

  if (error) throw error;
}

export async function deleteConversation(conversationId: string) {
  const { error } = await supabase
    .from('conversations')
    .delete()
    .eq('id', conversationId);

  if (error) throw error;
}

export async function streamChat(
  messages: Message[],
  systemPrompt?: string,
  instructions?: string,
  fileContexts?: { name: string; content: string }[]
): Promise<ReadableStream> {
  const authToken = (await supabase.auth.getSession()).data.session?.access_token;

  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-stream`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        systemPrompt,
        instructions,
        fileContexts,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to stream chat: ${response.statusText}`);
  }

  return response.body!;
}

// ========== 커스텀 GPT 관리 ==========

export async function createCustomGPT(
  userId: string,
  name: string,
  description: string,
  systemPrompt: string,
  instructions: string,
  avatarUrl?: string,
  isPublic: boolean = false
): Promise<CustomGPT> {
  const { data, error } = await supabase
    .from('custom_gpts')
    .insert({
      user_id: userId,
      name,
      description,
      system_prompt: systemPrompt,
      instructions,
      avatar_url: avatarUrl,
      is_public: isPublic,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateCustomGPT(
  gptId: string,
  updates: Partial<Omit<CustomGPT, 'id' | 'user_id' | 'created_at'>>
): Promise<CustomGPT> {
  const { data, error } = await supabase
    .from('custom_gpts')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', gptId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteCustomGPT(gptId: string): Promise<void> {
  const { error } = await supabase.from('custom_gpts').delete().eq('id', gptId);

  if (error) throw error;
}

export async function fetchCustomGPTs(userId: string): Promise<CustomGPT[]> {
  const { data, error } = await supabase
    .from('custom_gpts')
    .select('*')
    .or(`user_id.eq.${userId},is_public.eq.true`)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function fetchCustomGPT(gptId: string): Promise<CustomGPT | null> {
  const { data, error } = await supabase
    .from('custom_gpts')
    .select('*')
    .eq('id', gptId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return data;
}
