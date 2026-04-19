import { Message } from '@/types';
import { Bot, User, FileText, Image as ImageIcon, FileJson, Download, GitBranch, RefreshCw, Copy, Check } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { useState } from 'react';

interface AttachedFileMeta {
  id: string;
  file_name: string;
  file_url: string;
  file_size: number;
  mime_type: string | null;
  is_revised?: boolean;
  storage_folder?: string;
  supersedes_id?: string | null;
}

interface ChatMessageProps {
  message: Message;
  isStreaming?: boolean;
  attachedFiles?: AttachedFileMeta[];
}

function FileIcon({ mimeType }: { mimeType: string | null }) {
  if (!mimeType) return <FileText className="w-4 h-4 text-gray-400" />;
  if (mimeType.startsWith('image/')) return <ImageIcon className="w-4 h-4 text-blue-400" />;
  if (mimeType === 'application/json') return <FileJson className="w-4 h-4 text-yellow-400" />;
  return <FileText className="w-4 h-4 text-gray-400" />;
}

function FileBadge({ isRevised, folder }: { isRevised?: boolean; folder?: string }) {
  if (isRevised) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30">
        <RefreshCw className="w-2.5 h-2.5" />
        수정본
      </span>
    );
  }
  if (folder === 'originals') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
        <GitBranch className="w-2.5 h-2.5" />
        원본
      </span>
    );
  }
  return null;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={handleCopy}
      className="absolute top-2 right-2 p-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white/70 hover:text-white transition-colors"
      title="복사"
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

function MarkdownContent({ content, isStreaming }: { content: string; isStreaming?: boolean }) {
  return (
    <div className="prose prose-sm dark:prose-invert max-w-none break-words
      prose-headings:font-semibold prose-headings:text-foreground
      prose-h1:text-xl prose-h2:text-lg prose-h3:text-base
      prose-p:text-foreground prose-p:leading-relaxed prose-p:my-1
      prose-strong:text-foreground prose-strong:font-semibold
      prose-em:text-foreground/90
      prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5
      prose-blockquote:border-l-2 prose-blockquote:border-primary/50 prose-blockquote:text-muted-foreground prose-blockquote:pl-3 prose-blockquote:italic
      prose-table:border-collapse prose-th:border prose-th:border-border prose-th:px-3 prose-th:py-1.5 prose-th:bg-muted/50
      prose-td:border prose-td:border-border prose-td:px-3 prose-td:py-1.5
      prose-hr:border-border
      prose-a:text-primary prose-a:underline-offset-2
      prose-code:before:content-none prose-code:after:content-none
      prose-code:bg-muted prose-code:text-foreground prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-code:font-mono
    ">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ node, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const codeText = String(children).replace(/\n$/, '');
            const isBlock = !!match || codeText.includes('\n');
            if (isBlock) {
              const lang = match ? match[1] : 'text';
              return (
                <div className="relative group my-2">
                  <div className="flex items-center justify-between bg-[#1e1e2e] rounded-t-lg px-4 py-1.5">
                    <span className="text-xs text-white/50 font-mono">{lang}</span>
                    <CopyButton text={codeText} />
                  </div>
                  <SyntaxHighlighter
                    style={oneDark as Record<string, React.CSSProperties>}
                    language={lang}
                    PreTag="div"
                    customStyle={{
                      margin: 0,
                      borderRadius: '0 0 8px 8px',
                      fontSize: '0.8rem',
                      padding: '1rem',
                    }}
                    {...(props as Record<string, unknown>)}
                  >
                    {codeText}
                  </SyntaxHighlighter>
                </div>
              );
            }
            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && (
        <span className="inline-block w-2 h-4 bg-foreground ml-1 animate-pulse align-middle" />
      )}
    </div>
  );
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function ChatMessage({ message, isStreaming = false, attachedFiles }: ChatMessageProps) {
  const isUser = message.role === 'user';

  return (
    <div className={`chat-message py-6 px-4 ${!isUser ? 'bg-muted/30' : ''}`}>
      <div className="max-w-3xl mx-auto flex gap-4">
        <Avatar className="h-8 w-8 flex-shrink-0">
          <AvatarFallback className={isUser ? 'bg-primary text-primary-foreground' : 'bg-accent'}>
            {isUser ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
          </AvatarFallback>
        </Avatar>

        <div className="flex-1 space-y-2 overflow-hidden">
          {/* 첨부 파일 표시 */}
          {attachedFiles && attachedFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-1">
              {attachedFiles.map((f) => (
                <div
                  key={f.id}
                  className={`flex items-center gap-2 border rounded-lg px-3 py-2 max-w-[260px] ${
                    f.is_revised
                      ? 'bg-amber-500/10 border-amber-500/30'
                      : 'bg-muted/60 border-border'
                  }`}
                >
                  {f.mime_type?.startsWith('image/') ? (
                    <img
                      src={f.file_url}
                      alt={f.file_name}
                      className="w-10 h-10 rounded object-cover flex-shrink-0"
                    />
                  ) : (
                    <FileIcon mimeType={f.mime_type} />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 mb-0.5">
                      <FileBadge isRevised={f.is_revised} folder={f.storage_folder} />
                    </div>
                    <div className="text-xs font-medium truncate">{f.file_name}</div>
                    <div className="text-xs text-muted-foreground">{formatSize(f.file_size)}</div>
                  </div>
                  <a
                    href={f.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-foreground transition-colors"
                    title="다운로드"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          )}

          {isUser ? (
            <div className="prose prose-sm dark:prose-invert max-w-none">
              <p className="whitespace-pre-wrap break-words m-0">{message.content}</p>
            </div>
          ) : (
            <MarkdownContent content={message.content} isStreaming={isStreaming} />
          )}
        </div>
      </div>
    </div>
  );
}
