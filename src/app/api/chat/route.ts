import { NextResponse } from 'next/server';
import { CHAT_TIMEOUT_MS, isChatOriginAllowed, MAX_CHAT_BODY_BYTES, parseChatPayload, type ChatPayload } from '@/core/chat';
import { ModelRequestError, requestModelAnswer } from '@/adapters/openai-compatible';

export const runtime = 'nodejs';
export const maxDuration = 65;

export async function POST(request: Request): Promise<Response> {
  if (!isChatOriginAllowed({ origin: request.headers.get('origin'), requestUrl: request.url, host: request.headers.get('host') })) {
    return NextResponse.json({ error: '不接受跨站模型请求。' }, { status: 403 });
  }
  if (!request.headers.get('content-type')?.includes('application/json')) return NextResponse.json({ error: '请使用 JSON 格式请求。' }, { status: 415 });
  let payload: ChatPayload;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > MAX_CHAT_BODY_BYTES) return NextResponse.json({ error: '对话内容过长，请开启新对话。' }, { status: 413 });
    const decoded: unknown = JSON.parse(text);
    payload = parseChatPayload(decoded);
  } catch (error) {
    return NextResponse.json({ error: error instanceof SyntaxError ? '请求 JSON 无效。' : error instanceof Error ? error.message : '模型参数无效。' }, { status: 400 });
  }
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(CHAT_TIMEOUT_MS)]);
    const reply = await requestModelAnswer(payload, signal);
    return NextResponse.json({ reply }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof ModelRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Error && error.name === 'TimeoutError') return NextResponse.json({ error: '模型响应超时，请稍后重试。' }, { status: 504 });
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return NextResponse.json({ error: '模型连接失败或返回格式无效，请核对服务地址和接口协议。' }, { status: 502 });
  }
}
