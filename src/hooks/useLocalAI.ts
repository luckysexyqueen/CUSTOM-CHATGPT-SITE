import { useState, useCallback, useRef } from 'react';
import {
  LoadStatus,
  loadLocalModel,
  generateLocalResponse,
  uploadAndSaveGGUF,
  listModelsInDB,
  deleteModelFromDB,
  resetLocalModel,
} from '@/lib/localAI';

export function useLocalAI() {
  const [status, setStatus] = useState<LoadStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [savedModels, setSavedModels] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const loadModel = useCallback(async (customKey?: string) => {
    setStatus('loading');
    setProgress(0);
    try {
      await loadLocalModel(
        (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        },
        customKey
      );
      setStatus('ready');
      setProgress(100);
    } catch (e) {
      console.error('로컬 모델 로드 실패:', e);
      setStatus('error');
      resetLocalModel();
    }
  }, []);

  const generate = useCallback(
    async (
      messages: { role: string; content: string }[],
      systemPrompt: string,
      onToken: (t: string) => void,
      onTranslating?: (msg: string) => void
    ) => {
      abortRef.current = new AbortController();
      return generateLocalResponse(messages, systemPrompt, onToken, abortRef.current.signal, onTranslating);
    },
    []
  );

  const abort = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const uploadModel = useCallback(async (file: File) => {
    setStatus('loading');
    setProgress(0);
    try {
      const key = await uploadAndSaveGGUF(file, (pct) => {
        setProgress(pct);
        setProgressLabel(`업로드 중... ${pct}%`);
      });
      resetLocalModel();
      await loadModel(key);
      await refreshSavedModels();
      return key;
    } catch (e) {
      setStatus('error');
      throw e;
    }
  }, [loadModel]);

  const refreshSavedModels = useCallback(async () => {
    const keys = await listModelsInDB();
    setSavedModels(keys);
  }, []);

  const deleteModel = useCallback(async (key: string) => {
    await deleteModelFromDB(key);
    resetLocalModel();
    setStatus('idle');
    await refreshSavedModels();
  }, [refreshSavedModels]);

  return {
    status,
    progress,
    progressLabel,
    savedModels,
    loadModel,
    generate,
    abort,
    uploadModel,
    deleteModel,
    refreshSavedModels,
  };
}
