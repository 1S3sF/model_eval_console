'use client';
import { useCallback, useEffect, useState } from 'react';
import { fetchMediaModel, type MediaModelStatus } from '@/adapters/media-model-client';
import type { MediaModelPurpose } from '@/types/media-model';

/** 读取服务端保存的视频 / 图片模型连接公开信息（不含密钥）。 */
export function useMediaModel(purpose: MediaModelPurpose) {
  const [model, setModel] = useState<MediaModelStatus | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try { setModel(await fetchMediaModel(purpose)); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '读取模型配置失败。'); }
  }, [purpose]);
  useEffect(() => { void reload(); }, [reload]);
  return { model, error, setModel };
}
