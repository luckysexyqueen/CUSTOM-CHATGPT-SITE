import { useState, useRef } from 'react';
import { Send, Cpu, Paperclip, X, FileText, Image, FileJson, FileArchive, FileAudio, FileVideo, File } from 'lucide-react';
import { LocalAIPanel } from './LocalAIPanel';
import { cn } from '@/lib/utils';
import { LoadStatus } from '@/lib/localAI';

export interface AttachedFile {
  file: File;
  preview?: string;
}

interface ChatInputProps {
  onSend: (message: string, attachments?: AttachedFile[]) => void;
  disabled?: boolean;
  localAIStatus: LoadStatus;
  localAIActive: boolean;
  localAIProgress: number;
  localAIProgressLabel: string;
  savedModels: string[];
  onToggleLocalAI: () => void;
  onLocalAILoad: () => void;
  onLocalAIUpload: (file: File) => void;
  onLocalAIDelete: (key: string) => void;
}

const MAX_SIZE_MB = 100;

function FileIcon({ mimeType }: { mimeType: string }) {
  if (mimeType.startsWith('image/')) return <Image className="w-4 h-4 text-blue-400" />;
  if (mimeType.startsWith('video/')) return <FileVideo className="w-4 h-4 text-purple-400" />;
  if (mimeType.startsWith('audio/')) return <FileAudio className="w-4 h-4 text-green-400" />;
  if (mimeType === 'application/json') return <FileJson className="w-4 h-4 text-yellow-400" />;
  if (mimeType === 'application/pdf') return <FileText className="w-4 h-4 text-red-400" />;
  if (mimeType.includes('zip') || mimeType.includes('rar') || mimeType.includes('compressed'))
    return <FileArchive className="w-4 h-4 text-orange-400" />;
  if (mimeType.startsWith('text/')) return <FileText className="w-4 h-4 text-gray-400" />;
  return <File className="w-4 h-4 text-gray-400" />;
}

export function ChatInput({
  onSend,
  disabled,
  localAIStatus,
  localAIActive,
  localAIProgress,
  localAIProgressLabel,
  savedModels,
  onToggleLocalAI,
  onLocalAILoad,
  onLocalAIUpload,
  onLocalAIDelete,
}: ChatInputProps) {
  const [input, setInput] = useState('');
  const [showLocalPanel, setShowLocalPanel] = useState(false);
  const [attachments, setAttachments] = useState<AttachedFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && attachments.length === 0) || disabled) return;
    onSend(input.trim(), attachments.length > 0 ? attachments : undefined);
    setInput('');
    setAttachments([]);
    attachments.forEach(a => { if (a.preview) URL.revokeObjectURL(a.preview); });
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  const addFiles = (files: FileList | File[]) => {
    const arr = Array.from(files);
    const valid: AttachedFile[] = [];
    for (const file of arr) {
      if (file.size > MAX_SIZE_MB * 1024 * 1024) {
        continue;
      }
      const preview = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
      valid.push({ file, preview });
    }
    setAttachments(prev => [...prev, ...valid]);
  };

  const removeAttachment = (idx: number) => {
    setAttachments(prev => {
      const next = [...prev];
      if (next[idx].preview) URL.revokeObjectURL(next[idx].preview!);
      next.splice(idx, 1);
      return next;
    });
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;
    const gguf = Array.from(files).find(f => f.name.endsWith('.gguf'));
    if (gguf) { onLocalAIUpload(gguf); setShowLocalPanel(true); return; }
    addFiles(files);
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 200) + 'px';
  };

  const canSend = (input.trim() || attachments.length > 0) && !disabled;

  return (
    <form
      onSubmit={handleSubmit}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className="border-t border-border bg-background"
    >
      {/* 숨김 파일 input — 항상 DOM에 존재 */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="*/*"
        style={{ display: 'none' }}
        onChange={handleFileInputChange}
      />

      <div className="max-w-3xl mx-auto px-4 pt-3 pb-4 space-y-2">
        {/* 로컬 AI 패널 */}
        {showLocalPanel && (
          <LocalAIPanel
            status={localAIStatus}
            progress={localAIProgress}
            progressLabel={localAIProgressLabel}
            savedModels={savedModels}
            onLoad={onLocalAILoad}
            onUpload={onLocalAIUpload}
            onDelete={onLocalAIDelete}
            onClose={() => setShowLocalPanel(false)}
          />
        )}

        {/* 첨부 파일 미리보기 행 */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-1">
            {attachments.map((att, idx) => (
              <div
                key={idx}
                className="relative group flex items-center gap-2 bg-muted border border-border rounded-xl px-3 py-2 text-sm max-w-[220px]"
              >
                {att.preview ? (
                  <img src={att.preview} alt={att.file.name} className="w-8 h-8 rounded object-cover flex-shrink-0" />
                ) : (
                  <FileIcon mimeType={att.file.type || ''} />
                )}
                <div className="flex-1 min-w-0">
                  <div className="truncate text-xs font-medium">{att.file.name}</div>
                  <div className="text-xs text-muted-foreground">{formatSize(att.file.size)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => removeAttachment(idx)}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 입력창 + 하단 버튼 행을 하나의 카드로 묶기 */}
        <div className="rounded-2xl border border-border bg-muted/20 focus-within:border-primary/50 transition-colors">
          {/* 텍스트 입력 */}
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleTextareaChange}
            onKeyDown={handleKeyDown}
            placeholder={localAIActive ? '로컬 AI (SexyGPT-v2) 에게 메시지...' : '메시지를 입력하세요...'}
            rows={1}
            disabled={disabled}
            className="w-full resize-none bg-transparent px-4 pt-3 pb-2 text-sm placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
            style={{ minHeight: '52px', maxHeight: '200px', lineHeight: '1.6', display: 'block' }}
          />

          {/* 구분선 */}
          <div className="h-px bg-border mx-3" />

          {/* 하단 버튼 행 */}
          <div className="flex items-center gap-2 px-3 py-2">

            {/* 📎 파일 첨부 버튼 — 텍스트 + 아이콘 */}
            <button
              type="button"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-colors select-none',
                'bg-muted text-foreground hover:bg-muted/80 border border-border',
                disabled && 'opacity-40 cursor-not-allowed pointer-events-none'
              )}
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>파일 첨부</span>
              {attachments.length > 0 && (
                <span className="ml-0.5 bg-primary text-primary-foreground rounded-full w-4 h-4 inline-flex items-center justify-center text-[10px]">
                  {attachments.length}
                </span>
              )}
            </button>

            {/* 🖥 로컬 AI 버튼 */}
            <button
              type="button"
              onClick={() => {
                onToggleLocalAI();
                setShowLocalPanel(v => !v);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-colors select-none border',
                localAIActive
                  ? 'bg-green-500/10 text-green-400 border-green-500/30 hover:bg-green-500/20'
                  : 'bg-muted text-foreground hover:bg-muted/80 border-border'
              )}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>로컬 AI</span>
              {localAIActive && <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />}
            </button>

            {/* 오른쪽 여백 */}
            <div className="flex-1" />

            {/* ▶ 전송 버튼 */}
            <button
              type="submit"
              disabled={!canSend}
              className={cn(
                'inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors',
                canSend
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'bg-muted text-muted-foreground cursor-not-allowed'
              )}
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="text-xs text-muted-foreground text-center">
          {localAIActive
            ? '🔒 로컬 AI 실행 중 — 데이터가 서버로 전송되지 않습니다'
            : 'Enter 전송 · Shift+Enter 줄바꿈 · 파일 첨부로 이미지·PDF·TXT 등 모든 파일 업로드'}
        </p>
      </div>
    </form>
  );
}
