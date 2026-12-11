import { buildPollRequest, buildSubmitRequest, buildTemplateValues, classifyTaskStatus, readResultLocation, readTaskError, readTaskId,
  renderHeaders, type HttpRequestPlan, type ResultLocation } from '../core/media-request.ts';
import type { TemplateValues } from '../core/media-template.ts';
import { encodeImageForModel, getMediaExtension, type MediaStore } from './media-store.ts';
import type { StoredMediaModelConnection } from './media-model-connection.ts';
import type { MediaGenerationInput, MediaModelPurpose, MediaTaskState } from '../types/media-model.ts';

export interface MediaJob { connection: StoredMediaModelConnection; purpose: MediaModelPurpose; store: MediaStore }

const MAX_DOWNLOAD_BYTES: Record<MediaModelPurpose, number> = { video: 500 * 1024 * 1024, image: 30 * 1024 * 1024 };
const DEFAULT_MIME: Record<MediaModelPurpose, string> = { video: 'video/mp4', image: 'image/png' };
const UPSTREAM_ERRORS: Record<number, string> = {
  400: '模型拒绝了请求，请核对请求体模板和模型标识。', 401: '模型鉴权失败，请核对 API Key 与请求头模板。',
  403: '当前密钥没有此模型的访问权限。', 404: '接口地址不存在，请核对提交或查询地址。', 429: '请求过于频繁或额度不足，请稍后重试。',
};

export class MediaRequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.name = 'MediaRequestError'; this.status = status; }
}

async function requestJson(plan: HttpRequestPlan, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(plan.url, { method: plan.body === undefined ? 'GET' : 'POST', headers: plan.body === undefined ? plan.headers
    : { 'Content-Type': 'application/json', ...plan.headers }, body: plan.body, redirect: 'error', signal });
  if (!response.ok) throw new MediaRequestError(502, UPSTREAM_ERRORS[response.status] ?? `模型服务返回错误（HTTP ${response.status}）。`);
  try { return await response.json(); } catch { throw new MediaRequestError(502, '模型服务返回的不是 JSON，请核对接口地址。'); }
}

async function buildValues(job: MediaJob, input: MediaGenerationInput): Promise<TemplateValues> {
  const { connection, store } = job;
  const images = await Promise.all(input.imageIds.map(id => encodeImageForModel(store, id, connection.template.imageTransport)));
  return buildTemplateValues({ apiKey: connection.apiKey, modelId: connection.modelId, input, images, imageItem: connection.template.imageItem });
}

async function downloadResult(job: MediaJob, location: ResultLocation, signal: AbortSignal): Promise<MediaTaskState> {
  const { purpose, store, connection } = job;
  if (location.kind === 'base64') {
    const bytes = new Uint8Array(Buffer.from(location.data.replace(/^data:[^,]*,/, ''), 'base64'));
    const mimeType = /^data:([^;,]+)/.exec(location.data)?.[1] ?? DEFAULT_MIME[purpose];
    return { status: 'succeeded', mediaId: await store.save({ bytes, mimeType }), mediaType: mimeType };
  }
  const headers = connection.template.downloadWithHeaders ? renderHeaders(connection.template, { apiKey: connection.apiKey }) : {};
  const response = await fetch(location.url, { headers, signal });
  if (!response.ok) throw new MediaRequestError(502, `结果文件下载失败（HTTP ${response.status}），链接可能已过期。`);
  if (Number(response.headers.get('content-length') ?? 0) > MAX_DOWNLOAD_BYTES[purpose]) throw new MediaRequestError(413, '结果文件过大。');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_DOWNLOAD_BYTES[purpose]) throw new MediaRequestError(413, '结果文件过大。');
  const reported = response.headers.get('content-type') ?? '';
  const mimeType = getMediaExtension(reported) ? reported.split(';')[0].trim() : DEFAULT_MIME[purpose];
  return { status: 'succeeded', mediaId: await store.save({ bytes, mimeType }), mediaType: mimeType };
}

/** 提交生成任务；同步接口直接下载结果，异步接口返回任务 ID 供后续查询。 */
export async function submitMediaTask(job: MediaJob, input: MediaGenerationInput, signal: AbortSignal): Promise<MediaTaskState> {
  const { template } = job.connection;
  const response = await requestJson(buildSubmitRequest(template, await buildValues(job, input)), signal);
  if (template.taskIdPath) return { status: 'running', taskId: readTaskId(template, response) };
  return downloadResult(job, readResultLocation(template, response, ''), signal);
}

/** 查询一次任务状态；成功时立即下载到本机，避免结果链接过期。 */
export async function pollMediaTask(job: MediaJob, taskId: string, signal: AbortSignal): Promise<MediaTaskState> {
  const { template, apiKey } = job.connection;
  const response = await requestJson(buildPollRequest(template, { apiKey, taskId }), signal);
  const status = classifyTaskStatus(template, response, taskId);
  if (status === 'running') return { status, taskId };
  if (status === 'failed') return { status, error: readTaskError(template, response) };
  return downloadResult(job, readResultLocation(template, response, taskId), signal);
}

const MAX_PREVIEW_STRING = 120;

function maskPreview(value: unknown, apiKey: string): unknown {
  if (typeof value === 'string') {
    const masked = apiKey ? value.split(apiKey).join('***') : value;
    return masked.length > MAX_PREVIEW_STRING ? `${masked.slice(0, 60)}…（共 ${masked.length} 字符）` : masked;
  }
  if (Array.isArray(value)) return value.map(item => maskPreview(item, apiKey));
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, maskPreview(child, apiKey)]));
}

/** 生成提交请求预览：不调用模型，密钥打码，长内容（如 base64 图片）截断。 */
export async function previewMediaRequest(job: MediaJob, input: MediaGenerationInput): Promise<unknown> {
  const plan = buildSubmitRequest(job.connection.template, await buildValues(job, input));
  return maskPreview({ url: plan.url, headers: plan.headers, body: JSON.parse(plan.body ?? 'null') }, job.connection.apiKey);
}
