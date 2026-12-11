import { NextResponse } from 'next/server';
import { isPublicDemo, PUBLIC_DEMO_REJECTION } from '@/core/public-demo';

/** 公网演示版在服务端统一拒绝所有接口，避免他人改写配置、消耗已保存的密钥或让服务器请求任意地址。 */
export function proxy(): NextResponse {
  if (!isPublicDemo(process.env.NEXT_PUBLIC_EVALSTUDIO_PUBLIC_DEMO)) return NextResponse.next();
  return NextResponse.json({ error: PUBLIC_DEMO_REJECTION }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
}

export const config = { matcher: '/api/:path*' };
