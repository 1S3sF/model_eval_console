'use client';
import { useEffect, useRef, useState } from 'react';
import { sendDemoChat, sendLiveChat } from '@/adapters/chat-client';
import { buildConversationMessages } from '@/core/chat';
import type { ChatSession, ModelConnection } from '@/types/workbench';
import { useWorkspace } from './workspace-provider';

export interface SendChatOptions { text: string; model: ModelConnection; mode: 'demo' | 'live'; apiKey: string; retry?: boolean }

export function useChatSession() {
  const { state, saveChat } = useWorkspace();
  const [selectedId, setSelectedId] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const controllerRef = useRef<AbortController | null>(null);
  const active = state.chats.find(session => session.id === selectedId);
  useEffect(() => () => controllerRef.current?.abort(), []);
  async function sendMessage(options: SendChatOptions) {
    if (controllerRef.current || (!options.text.trim() && !options.retry)) return;
    const session: ChatSession = active ?? { id: crypto.randomUUID(), title: options.text.trim().slice(0, 24),
      createdAt: new Date().toISOString(), model: { ...options.model }, mode: options.mode, messages: [] };
    const messages = options.retry ? session.messages : [...session.messages, { id: crypto.randomUUID(), role: 'user' as const, content: options.text.trim() }];
    const snapshot: ChatSession = { id: session.id, title: session.title, createdAt: session.createdAt,
      model: session.model, mode: session.mode, messages };
    const controller = new AbortController(); controllerRef.current = controller;
    setSelectedId(session.id); setSending(true); setError(''); saveChat(snapshot);
    try {
      const reply = options.mode === 'live' ? await sendLiveChat({ model: session.model, apiKey: options.apiKey,
        messages: buildConversationMessages(messages) }, controller.signal)
        : await sendDemoChat(messages.at(-1)?.content ?? '', controller.signal);
      controller.signal.throwIfAborted();
      saveChat({ ...snapshot, messages: [...messages, { id: crypto.randomUUID(), role: 'assistant', content: reply }] });
    } catch (cause) { setError(controller.signal.aborted ? '本次回答已停止，可以重试。' : cause instanceof Error ? cause.message : '聊天请求失败。'); }
    finally { controllerRef.current = null; setSending(false); }
  }
  function selectSession(id: string) { if (!sending) { setSelectedId(id); setError(''); } }
  return { active, sending, error, sendMessage, selectSession, stop: () => controllerRef.current?.abort() };
}
