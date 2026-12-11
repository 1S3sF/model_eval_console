import { isRecord } from '../utils/guards.ts';
import { renderJsonTemplate } from './media-template.ts';
import { MAX_REFERENCE_IMAGES } from './media-request.ts';
import type { ImageTransport, MediaGenerationInput, MediaModelTemplate, ResultFormat } from '../types/media-model.ts';

const TEXT_FIELDS = ['submitUrl', 'headers', 'body', 'imageItem', 'taskIdPath', 'pollUrl', 'statusPath', 'successValues',
  'failureValues', 'errorPath', 'resultPath', 'resultUrlTemplate'] as const;
const MAX_TEMPLATE_LENGTH = 8000;
const MAX_PROMPT_LENGTH = 4000;
const TRANSPORTS: readonly ImageTransport[] = ['data_url', 'base64', 'url'];
const FORMATS: readonly ResultFormat[] = ['url', 'base64'];
export const MEDIA_ID_PATTERN = /^[a-f0-9-]{36}\.(png|jpe?g|webp|mp4|webm|mov)$/;

function readText(value: Record<string, unknown>, key: string): string {
  const text = typeof value[key] === 'string' ? value[key].trim() : '';
  if (text.length > MAX_TEMPLATE_LENGTH) throw new Error(`模板字段 ${key} 过长。`);
  return text;
}

function assertTemplateShape(template: MediaModelTemplate): void {
  if (!template.submitUrl) throw new Error('请填写提交地址。');
  for (const [label, text] of [['请求头模板', template.headers || '{}'], ['请求体模板', template.body], ['单张图片模板', template.imageItem]] as const) {
    renderJsonTemplate(text, {}, label);
  }
  if (template.taskIdPath && (!template.pollUrl || !template.statusPath || !template.successValues)) {
    throw new Error('异步接口需要填写查询地址、状态字段和成功状态值。');
  }
  if (!template.resultPath && !template.resultUrlTemplate) throw new Error('请填写结果字段或结果下载地址模板。');
}

/** 校验并规整接入模板；只检查结构，不发起网络请求。 */
export function parseMediaTemplate(value: unknown): MediaModelTemplate {
  if (!isRecord(value)) throw new Error('接入模板格式无效。');
  const texts = Object.fromEntries(TEXT_FIELDS.map(key => [key, readText(value, key)])) as Record<typeof TEXT_FIELDS[number], string>;
  const interval = Number(value.pollIntervalSeconds);
  if (!Number.isInteger(interval) || interval < 2 || interval > 60) throw new Error('查询间隔需要是 2–60 之间的整数秒。');
  const imageTransport = TRANSPORTS.find(item => item === value.imageTransport);
  const resultFormat = FORMATS.find(item => item === value.resultFormat);
  if (!imageTransport || !resultFormat) throw new Error('图片传递方式或结果格式无效。');
  const template = { ...texts, imageItem: texts.imageItem || '"{{image}}"', pollIntervalSeconds: interval, imageTransport, resultFormat,
    downloadWithHeaders: value.downloadWithHeaders === true };
  assertTemplateShape(template);
  return template;
}

/** 校验一次生成请求的输入。 */
export function parseGenerationInput(value: unknown): MediaGenerationInput {
  if (!isRecord(value) || typeof value.prompt !== 'string' || !value.prompt.trim()) throw new Error('请填写提示词。');
  if (value.prompt.length > MAX_PROMPT_LENGTH) throw new Error('提示词过长。');
  const imageIds = Array.isArray(value.imageIds) ? value.imageIds : [];
  if (imageIds.length > MAX_REFERENCE_IMAGES || !imageIds.every(id => typeof id === 'string' && MEDIA_ID_PATTERN.test(id))) {
    throw new Error(`参考图最多 ${MAX_REFERENCE_IMAGES} 张，且必须是本机上传的图片。`);
  }
  const duration = value.duration === undefined || value.duration === '' ? undefined : Number(value.duration);
  if (duration !== undefined && (!Number.isFinite(duration) || duration <= 0 || duration > 60)) throw new Error('时长需要在 0–60 秒之间。');
  const ratio = typeof value.ratio === 'string' && value.ratio.trim() ? value.ratio.trim().slice(0, 20) : undefined;
  return { prompt: value.prompt.trim(), imageIds: imageIds as string[], duration, ratio };
}
