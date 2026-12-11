'use client';
import { useEffect, useRef, useState } from 'react';
import { tossThreeCoins } from '@/adapters/coin-random';
import { resolveHexagram, LINE_NAMES } from '@/core/iching';
import { buildTimeDivination, formatBeijingInput } from '@/core/time-divination';
import type { CoinThrow, DivinationResult } from '@/types/iching';

const TOSS_ANIMATION_MS = 850;

export function useDivination() {
  const [method, setMethod] = useState<'coins' | 'time'>('coins');
  const [question, setQuestion] = useState('');
  const [time, setTime] = useState('');
  const [throws, setThrows] = useState<CoinThrow[]>([]);
  const [result, setResult] = useState<DivinationResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { setTime(formatBeijingInput(new Date())); return () => clearTimeout(timerRef.current); }, []);
  function reset(nextMethod = method) {
    clearTimeout(timerRef.current); setMethod(nextMethod); setThrows([]); setResult(undefined); setBusy(false); setError('');
  }
  function tossCoins() {
    if (busy || throws.length === 6) return;
    setError('');
    try {
      const next = [...throws, tossThreeCoins()];
      setBusy(true);
      timerRef.current = setTimeout(() => {
        setThrows(next); setBusy(false);
        if (next.length === 6) setResult({ method: 'coins', question: question.trim(), createdAt: new Date().toISOString(), values: next.map(item => item.value), ...resolveHexagram(next.map(item => item.value)), evidence: next.map((item, index) => `${LINE_NAMES[index]}：${item.faces.join(' + ')} = ${item.value}；正面记3、背面记2。`) });
      }, TOSS_ANIMATION_MS);
    } catch (cause) { setError(cause instanceof Error ? cause.message : '铜钱起卦失败'); }
  }
  function castTime() {
    setError('');
    try { setResult(buildTimeDivination({ moment: new Date(`${time}:00+08:00`), question })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '时间起卦失败'); }
  }
  return { method, question, setQuestion, time, setTime, throws, result, busy, error, reset, tossCoins, castTime };
}
