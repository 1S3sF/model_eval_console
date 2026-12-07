import { NextResponse } from 'next/server';
import { isChatOriginAllowed, MAX_CHAT_BODY_BYTES } from '@/core/chat';
import { DIFY_CHUNK_SIZE, validateDifyTraining } from '@/core/dify-training';
import { generateDifyChunk } from '@/adapters/dify-training';
import { isRecord } from '@/utils/guards';
import type { DatasetConfig } from '@/types/workbench';

export const runtime = 'nodejs';
export const maxDuration = 100;

export async function POST(request: Request): Promise<Response> {
  if (!isChatOriginAllowed({origin:request.headers.get('origin'),host:request.headers.get('host'),requestUrl:request.url})) return NextResponse.json({error:'不接受跨站请求。'},{status:403});
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > MAX_CHAT_BODY_BYTES) throw new Error('请求过大。');
    const input: unknown = JSON.parse(text);
    if (!isRecord(input) || !isRecord(input.config) || !['topic','requirements'].every(key => typeof input.config === 'object' && input.config !== null && typeof (input.config as Record<string, unknown>)[key] === 'string')
      || typeof input.config.sampleCount !== 'number' || typeof input.config.trainRatio !== 'number') throw new Error('生成参数格式无效。');
    const config = input.config as unknown as DatasetConfig;
    const error = validateDifyTraining(config); if (error) throw new Error(error);
    if (!Number.isInteger(input.offset) || Number(input.offset) < 0 || !Number.isInteger(input.count) || Number(input.count) < 1 || Number(input.count) > DIFY_CHUNK_SIZE || Number(input.offset) + Number(input.count) > config.sampleCount) throw new Error('分批生成范围无效。');
    if (!Array.isArray(input.excluded) || input.excluded.length > 100 || !input.excluded.every(item=>typeof item==='string'&&item.length<=8000)) throw new Error('去重上下文无效。');
    const result = await generateDifyChunk({config,count:Number(input.count),offset:Number(input.offset),excluded:input.excluded,signal:AbortSignal.any([request.signal,AbortSignal.timeout(90000)])});
    return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}});
  } catch (cause) {
    if (request.signal.aborted) return new Response(null,{status:499});
    const message = cause instanceof Error && cause.name === 'TimeoutError' ? 'Dify生成超时，请减少条数后重试。' : cause instanceof Error ? cause.message : '训练数据生成失败。';
    return NextResponse.json({error:message},{status:400});
  }
}
