import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { getChatEndpoint } from '../core/chat.ts';
import { isRecord } from '../utils/guards.ts';
import type { ModelEndpointInfo, ModelPurpose } from '../types/model-endpoint.ts';
import type { ModelConnection } from '../types/workbench.ts';

export interface StoredModelConnection extends ModelConnection { apiKey: string }

const MAX_FIELD_LENGTH = 200;
const MAX_KEY_LENGTH = 4096;
export const MODEL_PURPOSE_LABELS: Record<ModelPurpose, string> = { target: '被测模型', judge: '裁判模型', writer: '报告撰写模型' };

function getConnectionPath(purpose: ModelPurpose): string {
  return join(process.cwd(), `.model-${purpose}.local.json`);
}

/** 校验并规整连接资料；apiKey 为空时沿用 previous 中同一地址的密钥。 */
export function parseModelConnection(value: unknown, previous?: StoredModelConnection): StoredModelConnection {
  if (!isRecord(value) || typeof value.baseUrl !== 'string' || !value.baseUrl.trim()) throw new Error('请填写模型接入地址。');
  getChatEndpoint(value.baseUrl);
  const [name, modelId, apiKey] = [value.name, value.modelId, value.apiKey].map(field => typeof field === 'string' ? field.trim() : '');
  if (name.length > MAX_FIELD_LENGTH || modelId.length > MAX_FIELD_LENGTH) throw new Error('模型名称或标识过长。');
  if (apiKey.length > MAX_KEY_LENGTH || /[\r\n]/.test(apiKey)) throw new Error('API Key 格式无效。');
  const baseUrl = value.baseUrl.trim();
  const keptKey = !apiKey && previous?.baseUrl === baseUrl ? previous.apiKey : apiKey;
  return { name: name || modelId || '未命名模型', baseUrl, modelId, apiKey: keptKey };
}

export async function readModelConnection(purpose: ModelPurpose): Promise<StoredModelConnection | undefined> {
  try { return parseModelConnection(JSON.parse(await readFile(getConnectionPath(purpose), 'utf8'))); }
  catch (cause) {
    if (isRecord(cause) && cause.code === 'ENOENT') return undefined;
    throw new Error(`${MODEL_PURPOSE_LABELS[purpose]}的本机配置无法读取，请在接入设置重新保存。`);
  }
}

export async function requireModelConnection(purpose: ModelPurpose): Promise<StoredModelConnection> {
  const connection = await readModelConnection(purpose);
  if (!connection) throw new Error(`尚未配置${MODEL_PURPOSE_LABELS[purpose]}，请先在接入设置填写并保存。`);
  return connection;
}

export async function saveModelConnection(purpose: ModelPurpose, connection: StoredModelConnection): Promise<void> {
  const path = getConnectionPath(purpose); const pending = `${path}.${randomUUID()}.tmp`;
  await writeFile(pending, JSON.stringify(connection), { mode: 0o600 }); await rename(pending, path);
}

export function toEndpointInfo(connection: StoredModelConnection | undefined): ModelEndpointInfo {
  return connection ? { name: connection.name, baseUrl: connection.baseUrl, modelId: connection.modelId, configured: true }
    : { name: '', baseUrl: '', modelId: '', configured: false };
}
