'use client';
import { useEffect, useRef, useState } from 'react';
import { pollMediaGeneration, submitMediaGeneration } from '@/adapters/media-model-client';
import type { MediaGenerationInput, MediaModelPurpose, MediaTaskState } from '@/types/media-model';

export type MediaTaskView = { phase: 'idle' } | { phase: 'submitting' } | (MediaTaskState & { phase: 'task' });

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});

/** 提交一次生成并按间隔查询，直到成功或失败；离开页面时停止查询（任务仍在模型侧继续）。 */
export function useMediaTask(purpose: MediaModelPurpose) {
  const [view, setView] = useState<MediaTaskView>({ phase: 'idle' });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function start(input: MediaGenerationInput, intervalSeconds: number) {
    controller.current?.abort();
    const current = new AbortController(); controller.current = current;
    setView({ phase: 'submitting' });
    try {
      let state = await submitMediaGeneration(purpose, input, current.signal);
      setView({ ...state, phase: 'task' });
      while (state.status === 'running') {
        await wait(intervalSeconds * 1000, current.signal);
        state = await pollMediaGeneration(purpose, state.taskId, current.signal);
        setView({ ...state, phase: 'task' });
      }
    } catch (cause) {
      if (current.signal.aborted) return;
      setView({ phase: 'task', status: 'failed', error: cause instanceof Error ? cause.message : '生成失败。' });
    }
  }
  return { view, start, busy: view.phase === 'submitting' || (view.phase === 'task' && view.status === 'running') };
}
