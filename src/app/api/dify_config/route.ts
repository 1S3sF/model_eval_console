import { NextResponse } from 'next/server';
import { isChatOriginAllowed, MAX_CHAT_BODY_BYTES } from '@/core/chat';
import { parseDifyConnection, readDifyConnection, readDifySchema, saveDifyConnection } from '@/adapters/dify-connection';

export const runtime='nodejs';
export const dynamic='force-dynamic';

async function handleConfiguration(request: Request, save: boolean): Promise<Response> {
  if (!isChatOriginAllowed({origin:request.headers.get('origin'),host:request.headers.get('host'),requestUrl:request.url})) return NextResponse.json({error:'不接受跨站请求。'},{status:403});
  try {
    const selected=new URL(request.url).searchParams.get('purpose')??'training';
    if(selected!=='training'&&selected!=='evaluation')throw new Error('Dify接入用途无效。');
    const text=save?await request.text():'';
    if(new TextEncoder().encode(text).length>MAX_CHAT_BODY_BYTES) throw new Error('配置内容过大。');
    const connection=save?parseDifyConnection(JSON.parse(text)):await readDifyConnection(selected);
    const schema=await readDifySchema(connection,AbortSignal.any([request.signal,AbortSignal.timeout(20000)]),selected);
    if(save)await saveDifyConnection(connection,selected);
    return NextResponse.json(schema,{headers:{'Cache-Control':'no-store'}});
  } catch(cause) {
    const message=cause instanceof TypeError||cause instanceof SyntaxError?'Dify配置无效或网络连接失败，请检查地址和输入。':cause instanceof Error?cause.message:'读取Dify配置失败。';
    return NextResponse.json({error:message},{status:400});
  }
}
export async function GET(request:Request){return handleConfiguration(request,false);}
export async function POST(request:Request){return handleConfiguration(request,true);}
