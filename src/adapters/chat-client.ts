import { CHAT_TIMEOUT_MS, selectChatContext, type ChatPayload } from '../core/chat.ts';
import { isRecord } from '../utils/guards.ts';

export async function sendLiveChat(payload: ChatPayload, signal: AbortSignal): Promise<string> {
  const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, messages: selectChatContext(payload.messages) }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(CHAT_TIMEOUT_MS + 5000)]) });
  const result: unknown = await response.json();
  if (!response.ok) throw new Error(isRecord(result) && typeof result.error === 'string' ? result.error : '模型请求失败。');
  if (!isRecord(result) || typeof result.reply !== 'string') throw new Error('未收到可显示的模型回答。');
  return result.reply;
}

export async function sendDemoChat(question: string, signal: AbortSignal): Promise<string> {
  await new Promise<void>(resolve => setTimeout(resolve, 650));
  signal.throwIfAborted();
  return `这是演示回复，未调用训练模型。\n\n你问的是：「${question}」\n\n接入真实模型后，这里会展示模型的实际回答。你可以围绕准确性、表达风格与知识覆盖提出问题，并与评测结果对照。`;
}
