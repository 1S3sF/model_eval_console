import { createFileMediaStore } from '@/adapters/media-store';
import { RouteError, toErrorResponse } from '@/adapters/model-route';
import { isRecord } from '@/utils/guards';

export const runtime = 'nodejs';

/** 读取本机保存的图片或视频，供页面预览与播放。 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { bytes, mimeType } = await createFileMediaStore().read((await params).id);
    return new Response(Buffer.from(bytes), { headers: { 'Content-Type': mimeType, 'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff' } });
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') return toErrorResponse(new RouteError(404, '文件不存在。'), request);
    return toErrorResponse(error, request);
  }
}
