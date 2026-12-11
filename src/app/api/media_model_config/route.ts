import { NextResponse } from 'next/server';
import { parseMediaModelConnection, readMediaModelConnection, saveMediaModelConnection, toMediaModelInfo } from '@/adapters/media-model-connection';
import { readJsonBody, readMediaPurpose, toErrorResponse } from '@/adapters/model-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(request: Request): Promise<Response> {
  try { return NextResponse.json(toMediaModelInfo(await readMediaModelConnection(readMediaPurpose(request))), { headers: NO_STORE }); }
  catch (error) { return toErrorResponse(error, request); }
}

/** 只校验模板结构后保存，不自动调用模型：视频生成单次费用较高，由“试生成”单独确认。 */
export async function POST(request: Request): Promise<Response> {
  try {
    const purpose = readMediaPurpose(request);
    const connection = parseMediaModelConnection(await readJsonBody(request), await readMediaModelConnection(purpose));
    await saveMediaModelConnection(purpose, connection);
    return NextResponse.json(toMediaModelInfo(connection), { headers: NO_STORE });
  } catch (error) { return toErrorResponse(error, request); }
}
