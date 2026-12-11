import { NextResponse } from 'next/server';
import { isChatOriginAllowed, MAX_CHAT_BODY_BYTES } from '../core/chat.ts';
import { ModelRequestError } from './openai-compatible.ts';
import { MODEL_PURPOSES, type ModelPurpose } from '../types/model-endpoint.ts';
import { MEDIA_MODEL_PURPOSES, type MediaModelPurpose } from '../types/media-model.ts';
import { MediaRequestError } from './media-generation.ts';

/** 读取同源 JSON 请求体；跨站、超长或非 JSON 时抛出带状态码的错误。 */
export async function readJsonBody(request: Request): Promise<unknown> {
  if (!isChatOriginAllowed({ origin: request.headers.get('origin'), requestUrl: request.url, host: request.headers.get('host') })) {
    throw new RouteError(403, '不接受跨站请求。');
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_CHAT_BODY_BYTES) throw new RouteError(413, '请求内容过长。');
  try { return JSON.parse(text); } catch { throw new RouteError(400, '请求 JSON 无效。'); }
}

export function readPurpose(request: Request): ModelPurpose {
  const purpose = new URL(request.url).searchParams.get('purpose');
  if (!MODEL_PURPOSES.includes(purpose as ModelPurpose)) throw new RouteError(400, '模型用途无效。');
  return purpose as ModelPurpose;
}

export function readMediaPurpose(request: Request): MediaModelPurpose {
  const purpose = new URL(request.url).searchParams.get('purpose');
  if (!MEDIA_MODEL_PURPOSES.includes(purpose as MediaModelPurpose)) throw new RouteError(400, '模型用途无效。');
  return purpose as MediaModelPurpose;
}

export class RouteError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.name = 'RouteError'; this.status = status; }
}

/** 统一把上游模型错误转成脱敏响应，不回显上游原文。 */
export function toErrorResponse(error: unknown, request: Request): Response {
  if (request.signal.aborted) return new Response(null, { status: 499 });
  if (error instanceof RouteError || error instanceof ModelRequestError || error instanceof MediaRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof Error && error.name === 'TimeoutError') return NextResponse.json({ error: '模型响应超时，请稍后重试。' }, { status: 504 });
  if (error instanceof TypeError) return NextResponse.json({ error: '模型连接失败，请核对服务地址和网络。' }, { status: 502 });
  return NextResponse.json({ error: error instanceof Error ? error.message : '模型请求失败。' }, { status: 400 });
}
