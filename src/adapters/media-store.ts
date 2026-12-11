import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { MEDIA_ID_PATTERN } from '../core/media-model-validation.ts';
import type { ImageTransport } from '../types/media-model.ts';

export interface StoredMedia { bytes: Uint8Array; mimeType: string }

/** 本机媒体存储：图片与视频保存为 media/<uuid>.<扩展名>，不进入 Git。运行时目录不需要构建追踪，故文件调用标注 turbopackIgnore。 */
export interface MediaStore {
  save(media: StoredMedia): Promise<string>;
  read(id: string): Promise<StoredMedia>;
}

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
};
const MIME_TYPES: Record<string, string> = Object.fromEntries(Object.entries(EXTENSIONS).map(([mime, ext]) => [ext, mime]));
MIME_TYPES.jpeg = 'image/jpeg';

export function getMediaExtension(mimeType: string): string | undefined {
  return EXTENSIONS[mimeType.split(';')[0].trim().toLowerCase()];
}

export function createFileMediaStore(root = join(process.cwd(), 'media')): MediaStore {
  return {
    async save({ bytes, mimeType }) {
      const extension = getMediaExtension(mimeType);
      if (!extension) throw new Error(`不支持的文件类型：${mimeType || '未知'}。`);
      await mkdir(/*turbopackIgnore: true*/ root, { recursive: true });
      const id = `${randomUUID()}.${extension}`; const pending = join(root, `${id}.tmp`);
      await writeFile(/*turbopackIgnore: true*/ pending, bytes); await rename(/*turbopackIgnore: true*/ pending, join(/*turbopackIgnore: true*/ root, id));
      return id;
    },
    async read(id) {
      if (!MEDIA_ID_PATTERN.test(id)) throw new Error('媒体文件编号无效。');
      const mimeType = MIME_TYPES[id.split('.').pop() ?? ''];
      return { bytes: new Uint8Array(await readFile(/*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ root, id))), mimeType };
    },
  };
}

/** 把本机图片编码成模型需要的形式；url 方式需要公网链接，本机图片无法提供。 */
export async function encodeImageForModel(store: MediaStore, id: string, transport: ImageTransport): Promise<string> {
  if (transport === 'url') throw new Error('该模型只接受公网图片链接，本机上传的图片无法直接使用。请换用支持 base64 的接入方式。');
  const { bytes, mimeType } = await store.read(id);
  const encoded = Buffer.from(bytes).toString('base64');
  return transport === 'base64' ? encoded : `data:${mimeType};base64,${encoded}`;
}
