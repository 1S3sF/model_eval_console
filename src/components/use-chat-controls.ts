'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { ChatSession } from '@/types/workbench';
import { parseChatPayload } from '@/core/chat';
import type { ChatConfiguration } from './chat-connection';
import { useChatSession } from './use-chat-session';
import { useWorkspace } from './workspace-provider';

export function useChatControls() {
  const { state, modelCredential, rememberModelCredential, saveSettings } = useWorkspace();
  const searchParams = useSearchParams();
  const requestedMode = searchParams.get('mode');
  const chat = useChatSession();
  const mode = requestedMode === 'demo' ? 'demo' : requestedMode === 'live' || state.settings.model.baseUrl.trim() ? 'live' : 'demo';
  const [config, setConfig] = useState<ChatConfiguration>({ model: { ...state.settings.model }, mode,
    apiKey: modelCredential.baseUrl === state.settings.model.baseUrl.trim() ? modelCredential.apiKey : '' });
  const [input, setInput] = useState('');
  const [validation, setValidation] = useState('');
  const [connectionOpen, setConnectionOpen] = useState(searchParams.get('connect') === '1');
  function applyConnection(next: ChatConfiguration) {
    chat.selectSession(''); setConfig(next); setValidation(''); setConnectionOpen(false);
    rememberModelCredential({ baseUrl: next.model.baseUrl, apiKey: next.apiKey });
    saveSettings({ ...state.settings, model: next.model });
  }
  function sendQuestion(retry = false) {
    const text = retry ? chat.active?.messages.at(-1)?.content ?? '' : input.trim();
    if (!text || chat.sending) return;
    try { if (config.mode === 'live') parseChatPayload({ ...config, messages: [{ role: 'user', content: text }] }); }
    catch (cause) { setValidation(cause instanceof Error ? cause.message : '请检查接入地址。'); setConnectionOpen(true); return; }
    setValidation(''); setInput(''); void chat.sendMessage({ ...config, text, retry });
  }
  function selectHistory(session: ChatSession) {
    chat.selectSession(session.id); setConfig({ model: session.model, mode: session.mode, apiKey: '' });
    rememberModelCredential({ baseUrl: '', apiKey: '' }); setInput(''); setValidation('');
  }
  function newChat() { chat.selectSession(''); setInput(''); setValidation(''); }
  return { chat, config, input, setInput, validation, connectionOpen, setConnectionOpen, applyConnection, sendQuestion, selectHistory, newChat };
}
