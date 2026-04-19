import { useRef } from 'react';
import { Cpu, Upload, Trash2, X, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { LoadStatus } from '@/lib/localAI';

interface LocalAIPanelProps {
  status: LoadStatus;
  progress: number;
  progressLabel: string;
  savedModels: string[];
  onLoad: () => void;
  onUpload: (file: File) => void;
  onDelete: (key: string) => void;
  onClose: () => void;
}

export function LocalAIPanel({
  status,
  progress,
  progressLabel,
  savedModels,
  onLoad,
  onUpload,
  onDelete,
  onClose,
}: LocalAIPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.name.endsWith('.gguf')) {
      onUpload(file);
    }
    e.target.value = '';
  };

  const statusIcon = {
    idle: <Cpu className="w-5 h-5 text-muted-foreground" />,
    loading: <Loader2 className="w-5 h-5 text-blue-400 animate-spin" />,
    ready: <CheckCircle className="w-5 h-5 text-green-400" />,
    error: <AlertCircle className="w-5 h-5 text-red-400" />,
  }[status];

  const statusText = {
    idle: '로컬 AI 준비됨',
    loading: progressLabel || '로딩 중...',
    ready: 'SexyGPT-v2 실행 중',
    error: '로드 실패 — 다시 시도',
  }[status];

  return (
    <div className="absolute bottom-full mb-2 left-0 right-0 max-w-sm mx-auto bg-[#1e1e2e] border border-white/10 rounded-2xl shadow-2xl p-4 z-50">
      {/* 헤더 */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {statusIcon}
          <span className="text-sm font-medium text-white">{statusText}</span>
        </div>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onClose}>
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* 진행률 */}
      {status === 'loading' && (
        <div className="mb-3">
          <Progress value={progress} className="h-2" />
          <p className="text-xs text-muted-foreground mt-1 text-center">{progress}%</p>
        </div>
      )}

      {/* 모델 정보 */}
      <div className="bg-white/5 rounded-lg p-3 mb-3 text-xs text-white/70 space-y-1">
        <div className="font-semibold text-white/90">SexyGPT-v2 Thinking Female</div>
        <div>형식: GGUF Q4_K_M · wllama 엔진</div>
        <div>브라우저 오프라인 실행 · 완전 로컬</div>
      </div>

      {/* 버튼들 */}
      <div className="flex gap-2 mb-3">
        <Button
          size="sm"
          className={cn('flex-1', status === 'ready' ? 'bg-green-600 hover:bg-green-700' : '')}
          onClick={onLoad}
          disabled={status === 'loading' || status === 'ready'}
        >
          {status === 'ready' ? '실행 중' : status === 'error' ? '재시도' : '로드'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="flex-1"
          onClick={() => fileInputRef.current?.click()}
          disabled={status === 'loading'}
        >
          <Upload className="w-3 h-3 mr-1" />
          GGUF 업로드
        </Button>
      </div>

      {/* 저장된 모델 목록 */}
      {savedModels.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-white/50 mb-1">저장된 모델</p>
          {savedModels.map((key) => (
            <div
              key={key}
              className="flex items-center justify-between bg-white/5 rounded-lg px-3 py-2"
            >
              <span className="text-xs text-white/80 truncate max-w-[200px]">
                {key.replace('custom-', '')}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-red-400 hover:text-red-300"
                onClick={() => onDelete(key)}
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".gguf"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}
