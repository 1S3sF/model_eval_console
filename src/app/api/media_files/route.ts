import { NextResponse } from 'next/server';
import { isChatOriginAllowed } from '@/core/chat';
import { createFileMediaStore, getMediaExtension } from '@/adapters/media-store';
import { RouteError, toErrorResponse } from '@/adapters/model-route';

export const runtime = 'nodejs';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** 上传一张参考图到本机 media 目录，返回媒体编号。 */
export async function POST(request: Request): Promise<Response> {
  try {
    if (!isChatOriginAllowed({ origin: request.headers.get('origin'), requestUrl: request.url, host: request.headers.get('host') })) throw new RouteError(403, '不接受跨站请求。');
    const file = (await request.formData()).get('file');
    if (!(file instanceof File)) throw new RouteError(400, '请选择图片文件。');
    if (!file.type.startsWith('image/') || !getMediaExtension(file.type)) throw new RouteError(415, '只支持 PNG、JPEG、WebP 图片。');
    if (file.size > MAX_UPLOAD_BYTES) throw new RouteError(413, '单张图片不能超过 10MB。');
    const id = await createFileMediaStore().save({ bytes: new Uint8Array(await file.arrayBuffer()), mimeType: file.type });
    return NextResponse.json({ id }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return toErrorResponse(error, request); }
}
