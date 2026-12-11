import { NextResponse } from 'next/server';
import { CHAT_TIMEOUT_MS, type WireMessage } from '@/core/chat';
import { buildJudgeMessages, parseJudgeVerdict } from '@/core/judge';
import { buildWriterMessages, parseWrittenReport, type ReportFacts, type WriterSection } from '@/core/report-writer';
import { requireModelConnection, toEndpointInfo } from '@/adapters/model-connection';
import { requestModelAnswer } from '@/adapters/openai-compatible';
import { readJsonBody, RouteError, toErrorResponse } from '@/adapters/model-route';
import { isRecord } from '@/utils/guards';
import type { ModelPurpose } from '@/types/model-endpoint';

export const runtime = 'nodejs';
export const maxDuration = 125;
const REPORT_TIMEOUT_MS = 120000;
const MAX_REPORT_SECTIONS = 12;

function readText(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new RouteError(400, `缺少${label}。`);
  return value;
}

async function askModel(options: { purpose: ModelPurpose; messages: WireMessage[]; request: Request; timeout: number }) {
  const connection = await requireModelConnection(options.purpose);
  const answer = await requestModelAnswer({ model: connection, apiKey: connection.apiKey, messages: options.messages },
    AbortSignal.any([options.request.signal, AbortSignal.timeout(options.timeout)]));
  return { answer, connection };
}

function readSections(value: unknown): WriterSection[] {
  if (!Array.isArray(value) || value.length > MAX_REPORT_SECTIONS
    || !value.every(item => isRecord(item) && typeof item.id === 'string' && typeof item.title === 'string')) throw new RouteError(400, '报告章节格式无效。');
  return value as WriterSection[];
}

/** 评测三阶段：infer 调用被测模型，score 调用裁判模型，report 调用报告撰写模型。 */
export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody(request);
    if (!isRecord(body)) throw new RouteError(400, '请求格式无效。');
    if (body.stage === 'infer') {
      const { answer } = await askModel({ purpose: 'target', request, timeout: CHAT_TIMEOUT_MS,
        messages: [{ role: 'user', content: readText(body.question, '评测问题') }] });
      return NextResponse.json({ answer });
    }
    if (body.stage === 'score') {
      const { answer } = await askModel({ purpose: 'judge', request, timeout: CHAT_TIMEOUT_MS, messages: buildJudgeMessages({
        question: readText(body.question, '评测问题'), referenceAnswer: readText(body.referenceAnswer, '参考答案'), answer: readText(body.answer, '模型回答') }) });
      return NextResponse.json(parseJudgeVerdict(answer));
    }
    if (body.stage === 'report') {
      if (!isRecord(body.facts)) throw new RouteError(400, '缺少评测事实。');
      const sections = readSections(body.sections);
      const { answer, connection } = await askModel({ purpose: 'writer', request, timeout: REPORT_TIMEOUT_MS,
        messages: buildWriterMessages({ facts: body.facts as unknown as ReportFacts, sections }) });
      return NextResponse.json({ ...parseWrittenReport(answer, sections), writer: toEndpointInfo(connection) });
    }
    throw new RouteError(400, '评测阶段无效。');
  } catch (error) { return toErrorResponse(error, request); }
}
