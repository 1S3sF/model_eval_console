import { isRecord } from '../utils/guards.ts';
import type { MediaGenerationInput, MediaModelInfo, MediaModelPurpose, MediaModelTemplate, MediaTaskState } from '../types/media-model.ts';

export type MediaModelStatus = MediaModelInfo | { configured: false };
export interface MediaModelDraft { name: string; modelId: string; presetId: string; apiKey: string; template: MediaModelTemplate }

async function readResponse(response: Response, fallback: string): Promise<unknown> {
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(isRecord(result) && typeof result.error === 'string' ? result.error : fallback);
  return result;
}

export async function fetchMediaModel(purpose: MediaModelPurpose): Promise<MediaModelStatus> {
  return await readResponse(await fetch(`/api/media_model_config?purpose=${purpose}`, { cache: 'no-store' }), '读取模型配置失败。') as MediaModelStatus;
}

export async function saveMediaModel(purpose: MediaModelPurpose, draft: MediaModelDraft): Promise<MediaModelInfo> {
  const response = await fetch(`/api/media_model_config?purpose=${purpose}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) });
  return await readResponse(response, '保存失败。') as MediaModelInfo;
}

export async function uploadMediaImage(file: File): Promise<string> {
  const form = new FormData(); form.append('file', file);
  const result = await readResponse(await fetch('/api/media_files', { method: 'POST', body: form }), '图片上传失败。');
  if (!isRecord(result) || typeof result.id !== 'string') throw new Error('图片上传失败。');
  return result.id;
}

async function postGeneration(purpose: MediaModelPurpose, body: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`/api/media_generation?purpose=${purpose}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  return readResponse(response, '模型请求失败。');
}

export async function previewMediaGeneration(purpose: MediaModelPurpose, input: MediaGenerationInput): Promise<unknown> {
  const result = await postGeneration(purpose, { action: 'preview', input });
  return isRecord(result) ? result.request : result;
}

export async function submitMediaGeneration(purpose: MediaModelPurpose, input: MediaGenerationInput, signal?: AbortSignal): Promise<MediaTaskState> {
  return await postGeneration(purpose, { action: 'submit', input }, signal) as MediaTaskState;
}

export async function pollMediaGeneration(purpose: MediaModelPurpose, taskId: string, signal?: AbortSignal): Promise<MediaTaskState> {
  return await postGeneration(purpose, { action: 'poll', taskId }, signal) as MediaTaskState;
}

export function getMediaFileUrl(id: string): string {
  return `/api/media_files/${encodeURIComponent(id)}`;
}
