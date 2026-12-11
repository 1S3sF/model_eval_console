import { isRecord } from '../utils/guards.ts';
import { readJsonPath } from '../utils/json-path.ts';
import { renderImageItems, renderJsonTemplate, renderText, type TemplateValues } from './media-template.ts';
import type { MediaGenerationInput, MediaModelTemplate } from '../types/media-model.ts';

export const MAX_REFERENCE_IMAGES = 9;

export interface HttpRequestPlan { url: string; headers: Record<string, string>; body?: string }
export type ResultLocation = { kind: 'url'; url: string } | { kind: 'base64'; data: string };
export type TaskStatus = 'running' | 'succeeded' | 'failed';

/** 组装模板取值；images 为已按 imageTransport 编码好的图片。 */
export function buildTemplateValues(options: { apiKey: string; modelId: string; input: MediaGenerationInput; images: readonly string[]; imageItem: string }): TemplateValues {
  const { input, images } = options;
  const numbered = Object.fromEntries(images.map((image, index) => [`image_${index + 1}`, image]));
  return { apiKey: options.apiKey, model: options.modelId || undefined, prompt: input.prompt,
    images: images.length ? renderImageItems(options.imageItem, images) : undefined,
    duration: input.duration, ratio: input.ratio || undefined, ...numbered };
}

/** 校验接口地址只允许 http/https。 */
export function assertHttpUrl(value: string, label: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error(`${label}不是有效的网址。`); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(`${label}只支持 http 或 https。`);
  return url.toString();
}

export function renderHeaders(template: MediaModelTemplate, values: TemplateValues): Record<string, string> {
  const headers = renderJsonTemplate(template.headers || '{}', values, '请求头模板');
  if (!isRecord(headers)) throw new Error('请求头模板必须是 JSON 对象。');
  return Object.fromEntries(Object.entries(headers).map(([key, value]) => {
    if (typeof value !== 'string' || /[\r\n]/.test(value)) throw new Error(`请求头 ${key} 必须是单行文本。`);
    return [key, value];
  }));
}

export function buildSubmitRequest(template: MediaModelTemplate, values: TemplateValues): HttpRequestPlan {
  return { url: assertHttpUrl(renderText(template.submitUrl, values), '提交地址'), headers: renderHeaders(template, values),
    body: JSON.stringify(renderJsonTemplate(template.body, values, '请求体模板')) };
}

export function buildPollRequest(template: MediaModelTemplate, values: TemplateValues): HttpRequestPlan {
  return { url: assertHttpUrl(renderText(template.pollUrl, values), '查询地址'), headers: renderHeaders(template, values) };
}

export function readTaskId(template: MediaModelTemplate, response: unknown): string {
  const taskId = readJsonPath(response, template.taskIdPath);
  if (typeof taskId !== 'string' && typeof taskId !== 'number') throw new Error(`提交成功但没有在 ${template.taskIdPath} 找到任务 ID，请核对模板。`);
  return String(taskId);
}

function splitValues(list: string): string[] {
  return list.split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
}

/** 按状态字段判断任务进度；未列入成功或失败的状态都视为仍在生成。 */
export function classifyTaskStatus(template: MediaModelTemplate, response: unknown, taskId: string): TaskStatus {
  const status = String(readJsonPath(response, renderText(template.statusPath, { taskId })) ?? '').trim().toLowerCase();
  if (splitValues(template.successValues).includes(status)) return 'succeeded';
  return splitValues(template.failureValues).includes(status) ? 'failed' : 'running';
}

export function readTaskError(template: MediaModelTemplate, response: unknown): string {
  const message = template.errorPath ? readJsonPath(response, template.errorPath) : undefined;
  return typeof message === 'string' && message.trim() ? `模型返回失败：${message.trim().slice(0, 300)}` : '模型返回任务失败，未给出原因。';
}

/** 从成功响应中找到结果；配置了 resultUrlTemplate 时用它拼出下载地址。 */
export function readResultLocation(template: MediaModelTemplate, response: unknown, taskId: string): ResultLocation {
  const raw = template.resultPath ? readJsonPath(response, renderText(template.resultPath, { taskId })) : undefined;
  const result = typeof raw === 'string' ? raw.trim() : '';
  if (template.resultUrlTemplate) return { kind: 'url', url: assertHttpUrl(renderText(template.resultUrlTemplate, { taskId, result }), '结果下载地址') };
  if (!result) throw new Error(`任务已完成，但没有在 ${template.resultPath || '（未填写）'} 找到结果，请核对模板。`);
  return template.resultFormat === 'base64' ? { kind: 'base64', data: result } : { kind: 'url', url: assertHttpUrl(result, '结果地址') };
}
