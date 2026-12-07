import type { DifySchema, DifyPurpose } from '../types/dify.ts';
import { isRecord } from '../utils/guards.ts';

export async function fetchDifySchema(connection?: {baseUrl:string;apiKey:string},purpose:DifyPurpose='training'):Promise<DifySchema>{
  const response=await fetch(`/api/dify_config?purpose=${purpose}`,{method:connection?'POST':'GET',headers:connection?{'Content-Type':'application/json'}:undefined,
    body:connection?JSON.stringify(connection):undefined,cache:'no-store'});
  const result:unknown=await response.json();
  if(!response.ok)throw new Error(isRecord(result)&&typeof result.error==='string'?result.error:'Dify字段读取失败。');
  if(!isRecord(result)||!Array.isArray(result.fields)||typeof result.revision!=='string')throw new Error('Dify字段配置响应无效。');
  return result as unknown as DifySchema;
}
