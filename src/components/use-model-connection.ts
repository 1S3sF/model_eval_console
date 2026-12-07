'use client';
import { useEffect, useRef, useState } from 'react';
import { parseChatPayload } from '@/core/chat';
import { sendLiveChat } from '@/adapters/chat-client';
import type { ChatConfiguration } from './chat-connection';

export function useModelConnection(config: ChatConfiguration) {
  const [address, setAddress] = useState(config.model.baseUrl);
  const [modelId, setModelId] = useState(config.model.modelId);
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [status, setStatus] = useState<'untested' | 'testing' | 'success' | 'error'>('untested');
  const [message, setMessage] = useState('尚未测试连接。保存配置不会验证模型是否可用。');
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);
  function updateField(field: 'address' | 'modelId' | 'apiKey', value: string) {
    if (field === 'address') { setAddress(value); setModelId(''); setApiKey(''); }
    if (field === 'modelId') setModelId(value);
    if (field === 'apiKey') setApiKey(value);
    setStatus('untested'); setMessage('配置已变更，请重新测试连接。');
  }
  function readConfiguration(): ChatConfiguration {
    const payload = parseChatPayload({ model: { name: modelId.trim() || '我的模型', baseUrl: address, modelId }, apiKey,
      messages: [{ role: 'user', content: '这是接口连接测试，请简短回复。' }] });
    return { model: payload.model, apiKey: payload.apiKey, mode: 'live', verified: status === 'success' };
  }
  function reportError(cause: unknown) {
    setStatus('error'); setMessage(cause instanceof Error ? cause.message : '连接失败，请检查配置。');
  }
  async function testConnection() {
    if (controllerRef.current) return;
    const controller = new AbortController(); controllerRef.current = controller;
    try {
      const next = readConfiguration(); setStatus('testing'); setMessage('正在向模型发送测试请求…');
      await sendLiveChat(parseChatPayload({ ...next, messages: [{ role: 'user', content: '这是接口连接测试，请简短回复。' }] }), controller.signal);
      if (!controller.signal.aborted) { setStatus('success'); setMessage('测试成功：已收到该模型接口的有效回复。'); }
    } catch (cause) { if (!controller.signal.aborted) reportError(cause); }
    finally { controllerRef.current = null; }
  }
  return { address, modelId, apiKey, status, message, updateField, readConfiguration, reportError, testConnection };
}
