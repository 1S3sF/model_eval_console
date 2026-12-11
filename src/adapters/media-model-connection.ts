import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseMediaTemplate } from '../core/media-model-validation.ts';
import { isRecord } from '../utils/guards.ts';
import type { MediaModelConnection, MediaModelInfo, MediaModelPurpose } from '../types/media-model.ts';

export interface StoredMediaModelConnection extends MediaModelConnection { apiKey: string }

const MAX_FIELD_LENGTH = 200;
const MAX_KEY_LENGTH = 4096;
export const MEDIA_PURPOSE_LABELS: Record<MediaModelPurpose, string> = { video: '视频生成模型', image: '参考图生成模型' };

function getConnectionPath(purpose: MediaModelPurpose): string {
  return join(process.cwd(), `.media-model-${purpose}.local.json`);
}

/** 校验连接资料；apiKey 留空时沿用 previous 中同一提交地址的密钥。 */
export function parseMediaModelConnection(value: unknown, previous?: StoredMediaModelConnection): StoredMediaModelConnection {
  if (!isRecord(value)) throw new Error('接入资料格式无效。');
  const [name, modelId, presetId, apiKey] = [value.name, value.modelId, value.presetId, value.apiKey].map(field => typeof field === 'string' ? field.trim() : '');
  if ([name, modelId, presetId].some(field => field.length > MAX_FIELD_LENGTH)) throw new Error('名称、模型标识或预设过长。');
  if (apiKey.length > MAX_KEY_LENGTH || /[\r\n]/.test(apiKey)) throw new Error('API Key 格式无效。');
  const template = parseMediaTemplate(value.template);
  const keptKey = !apiKey && previous?.template.submitUrl === template.submitUrl ? previous.apiKey : apiKey;
  return { name: name || modelId || '未命名模型', modelId, presetId: presetId || 'custom', template, apiKey: keptKey };
}

export async function readMediaModelConnection(purpose: MediaModelPurpose): Promise<StoredMediaModelConnection | undefined> {
  try { return parseMediaModelConnection(JSON.parse(await readFile(getConnectionPath(purpose), 'utf8'))); }
  catch (cause) {
    if (isRecord(cause) && cause.code === 'ENOENT') return undefined;
    throw new Error(`${MEDIA_PURPOSE_LABELS[purpose]}的本机配置无法读取，请在接入设置重新保存。`);
  }
}

export async function requireMediaModelConnection(purpose: MediaModelPurpose): Promise<StoredMediaModelConnection> {
  const connection = await readMediaModelConnection(purpose);
  if (!connection) throw new Error(`尚未配置${MEDIA_PURPOSE_LABELS[purpose]}，请先在接入设置填写并保存。`);
  return connection;
}

export async function saveMediaModelConnection(purpose: MediaModelPurpose, connection: StoredMediaModelConnection): Promise<void> {
  const path = getConnectionPath(purpose); const pending = `${path}.${randomUUID()}.tmp`;
  await writeFile(pending, JSON.stringify(connection), { mode: 0o600 }); await rename(pending, path);
}

export function toMediaModelInfo(connection: StoredMediaModelConnection | undefined): MediaModelInfo | { configured: false } {
  if (!connection) return { configured: false };
  const { apiKey, ...visible } = connection;
  return { ...visible, configured: true, hasApiKey: apiKey.length > 0 };
}
