import { NextResponse } from 'next/server';
import { CHAT_TIMEOUT_MS } from '@/core/chat';
import { parseModelConnection, readModelConnection, saveModelConnection, toEndpointInfo } from '@/adapters/model-connection';
import { requestModelAnswer } from '@/adapters/openai-compatible';
import { readJsonBody, readPurpose, toErrorResponse } from '@/adapters/model-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 65;
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(request: Request): Promise<Response> {
  try { return NextResponse.json(toEndpointInfo(await readModelConnection(readPurpose(request))), { headers: NO_STORE }); }
  catch (error) { return toErrorResponse(error, request); }
}

/** 先实际调用一次模型，成功后才覆盖本机配置，避免错误资料替换可用连接。 */
export async function POST(request: Request): Promise<Response> {
  try {
    const purpose = readPurpose(request);
    const connection = parseModelConnection(await readJsonBody(request), await readModelConnection(purpose));
    await requestModelAnswer({ model: connection, apiKey: connection.apiKey, messages: [{ role: 'user', content: '这是接口连接测试，请简短回复。' }] },
      AbortSignal.any([request.signal, AbortSignal.timeout(CHAT_TIMEOUT_MS)]));
    await saveModelConnection(purpose, connection);
    return NextResponse.json(toEndpointInfo(connection), { headers: NO_STORE });
  } catch (error) { return toErrorResponse(error, request); }
}
