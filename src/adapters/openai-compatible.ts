import { extractChatAnswer, getChatEndpoint, type ChatPayload } from '../core/chat.ts';

export class ModelRequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.name = 'ModelRequestError'; this.status = status; }
}

const UPSTREAM_ERRORS: Record<number, string> = {
  400: '模型拒绝了请求。如果服务需要模型标识，请在接入窗口填写模型名称 / Model ID。',
  401: '模型鉴权失败，请核对 API Key。',
  403: '当前密钥没有此模型的访问权限。',
  404: '未找到模型接口，请核对 Base URL 与模型标识。',
  429: '模型请求过于频繁或额度不足，请稍后重试。',
};

export async function requestModelAnswer(payload: ChatPayload, signal: AbortSignal): Promise<string> {
  const response = await fetch(getChatEndpoint(payload.model.baseUrl), {
    method: 'POST', redirect: 'error', signal,
    headers: { 'Content-Type': 'application/json', ...(payload.apiKey ? { Authorization: `Bearer ${payload.apiKey}` } : {}) },
    body: JSON.stringify({ ...(payload.model.modelId ? { model: payload.model.modelId } : {}), messages: payload.messages, stream: false }),
  });
  if (!response.ok) throw new ModelRequestError(response.status, UPSTREAM_ERRORS[response.status] ?? `模型服务返回错误（HTTP ${response.status}），请稍后重试。`);
  const result: unknown = await response.json();
  return extractChatAnswer(result);
}
