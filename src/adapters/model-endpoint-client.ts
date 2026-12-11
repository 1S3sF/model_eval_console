import { isRecord } from '../utils/guards.ts';
import type { ModelEndpointInfo, ModelPurpose } from '../types/model-endpoint.ts';

async function readEndpointResponse(response: Response): Promise<ModelEndpointInfo> {
  const result: unknown = await response.json();
  if (!response.ok) throw new Error(isRecord(result) && typeof result.error === 'string' ? result.error : '读取模型配置失败。');
  if (!isRecord(result) || typeof result.configured !== 'boolean') throw new Error('模型配置接口返回格式无效。');
  return result as unknown as ModelEndpointInfo;
}

export async function fetchModelEndpoint(purpose: ModelPurpose): Promise<ModelEndpointInfo> {
  return readEndpointResponse(await fetch(`/api/model_config?purpose=${purpose}`, { cache: 'no-store' }));
}

/** 服务端会先实际调用一次模型，成功后才保存。 */
export async function saveModelEndpoint(purpose: ModelPurpose, connection: { name: string; baseUrl: string; modelId: string; apiKey: string }): Promise<ModelEndpointInfo> {
  return readEndpointResponse(await fetch(`/api/model_config?purpose=${purpose}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(connection) }));
}
