import { isRecord } from '../utils/guards.ts';
import type { ChatMessage, ModelConnection } from '../types/workbench.ts';

export const CHAT_TIMEOUT_MS = 60000;
export const MAX_CHAT_MESSAGE_LENGTH = 8000;
export const MAX_CHAT_MESSAGES = 40;
export const MAX_CHAT_BODY_BYTES = 128 * 1024;
export interface WireMessage { role: 'system' | 'user' | 'assistant'; content: string }
export interface ChatPayload { model: ModelConnection; apiKey: string; messages: WireMessage[] }

export function buildConversationMessages(messages: ChatMessage[]): WireMessage[] {
  return messages.map(({ role, content }) => ({ role, content }));
}

export function selectChatContext(messages: WireMessage[]): WireMessage[] {
  const system = messages[0]?.role === 'system' ? messages[0] : undefined;
  return system ? [system, ...messages.slice(1).slice(-(MAX_CHAT_MESSAGES - 1))] : messages.slice(-MAX_CHAT_MESSAGES);
}

export function isChatOriginAllowed(options: { origin: string | null; requestUrl: string; host: string | null }): boolean {
  // Next.js 可将 Request.url 主机规范化为 localhost；HTTP Host 才对应浏览器实际访问的主机。
  const url = new URL(options.requestUrl);
  const expected = `${url.protocol}//${options.host ?? url.host}`;
  return options.origin === null || options.origin === expected;
}

export function getChatEndpoint(address: string): string {
  const url = new URL(address.trim());
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new Error('模型地址需要是 HTTP / HTTPS URL，不能包含账号密码或锚点。');
  }
  url.pathname = url.pathname.replace(/\/+$/, '');
  if (!url.pathname.endsWith('/chat/completions')) url.pathname += '/chat/completions';
  return url.toString();
}

function isWireMessage(value: unknown): value is WireMessage {
  return isRecord(value) && ['system', 'user', 'assistant'].includes(String(value.role))
    && typeof value.content === 'string' && value.content.trim().length > 0 && value.content.length <= MAX_CHAT_MESSAGE_LENGTH;
}

export function parseChatPayload(value: unknown): ChatPayload {
  if (!isRecord(value) || !isRecord(value.model) || typeof value.model.baseUrl !== 'string'
    || !value.model.baseUrl.trim()) {
    throw new Error('请填写模型接入地址。');
  }
  if (value.model.modelId !== undefined && (typeof value.model.modelId !== 'string' || value.model.modelId.length > 200)) throw new Error('模型标识格式无效。');
  getChatEndpoint(value.model.baseUrl);
  if (!Array.isArray(value.messages) || !value.messages.length || value.messages.length > MAX_CHAT_MESSAGES
    || !value.messages.every(isWireMessage) || value.messages.at(-1)?.role !== 'user') throw new Error('消息格式无效，最后一条需要是用户问题。');
  if (value.apiKey !== undefined && (typeof value.apiKey !== 'string' || value.apiKey.length > 4096 || /[\r\n]/.test(value.apiKey))) throw new Error('API Key 格式无效。');
  return { model: { name: typeof value.model.name === 'string' ? value.model.name : '自定义模型',
    baseUrl: value.model.baseUrl.trim(), modelId: typeof value.model.modelId === 'string' ? value.model.modelId.trim() : '' },
    apiKey: typeof value.apiKey === 'string' ? value.apiKey.trim() : '', messages: value.messages };
}

export function extractChatAnswer(value: unknown): string {
  if (!isRecord(value) || !Array.isArray(value.choices) || !isRecord(value.choices[0])
    || !isRecord(value.choices[0].message)) throw new Error('接口返回格式不符合 Chat Completions 协议。');
  const content: unknown = value.choices[0].message.content;
  const answer = typeof content === 'string' ? content : Array.isArray(content)
    ? content.filter(isRecord).filter(block => block.type === 'text' && typeof block.text === 'string').map(block => block.text).join('') : '';
  if (!answer.trim()) throw new Error('模型未返回可显示的文本回答。');
  return answer;
}
