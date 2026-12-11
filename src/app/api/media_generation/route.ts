import { NextResponse } from 'next/server';
import { parseGenerationInput } from '@/core/media-model-validation';
import { requireMediaModelConnection } from '@/adapters/media-model-connection';
import { pollMediaTask, previewMediaRequest, submitMediaTask, type MediaJob } from '@/adapters/media-generation';
import { createFileMediaStore } from '@/adapters/media-store';
import { readJsonBody, readMediaPurpose, RouteError, toErrorResponse } from '@/adapters/model-route';
import { isRecord } from '@/utils/guards';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const NO_STORE = { 'Cache-Control': 'no-store' };
const REQUEST_TIMEOUT_MS = 120_000;
const DOWNLOAD_TIMEOUT_MS = 280_000;

function readTaskId(body: Record<string, unknown>): string {
  if (typeof body.taskId !== 'string' || !body.taskId.trim() || body.taskId.length > 200) throw new RouteError(400, '任务 ID 无效。');
  return body.taskId.trim();
}

/** action：preview 只渲染请求不调用模型；submit 提交任务；poll 查询一次，完成后下载到本机。 */
export async function POST(request: Request): Promise<Response> {
  try {
    const purpose = readMediaPurpose(request);
    const body = await readJsonBody(request);
    if (!isRecord(body)) throw new RouteError(400, '请求格式无效。');
    const job: MediaJob = { connection: await requireMediaModelConnection(purpose), purpose, store: createFileMediaStore() };
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(body.action === 'preview' ? REQUEST_TIMEOUT_MS : DOWNLOAD_TIMEOUT_MS)]);
    if (body.action === 'preview') return NextResponse.json({ request: await previewMediaRequest(job, parseGenerationInput(body.input)) }, { headers: NO_STORE });
    if (body.action === 'submit') return NextResponse.json(await submitMediaTask(job, parseGenerationInput(body.input), signal), { headers: NO_STORE });
    if (body.action === 'poll') return NextResponse.json(await pollMediaTask(job, readTaskId(body), signal), { headers: NO_STORE });
    throw new RouteError(400, '未知操作。');
  } catch (error) { return toErrorResponse(error, request); }
}
