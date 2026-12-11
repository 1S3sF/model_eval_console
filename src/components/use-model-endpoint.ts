'use client';
import { useCallback, useEffect, useState } from 'react';
import { fetchModelEndpoint } from '@/adapters/model-endpoint-client';
import type { ModelEndpointInfo, ModelPurpose } from '@/types/model-endpoint';

/** 读取服务端保存的模型连接公开信息（不含密钥）。 */
export function useModelEndpoint(purpose: ModelPurpose) {
  const [endpoint, setEndpoint] = useState<ModelEndpointInfo | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try { setEndpoint(await fetchModelEndpoint(purpose)); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '读取模型配置失败。'); }
  }, [purpose]);
  useEffect(() => { void reload(); }, [reload]);
  return { endpoint, error, reload, setEndpoint };
}
