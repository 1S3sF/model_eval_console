import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { isRecord } from '../utils/guards.ts';
import { parseDifyFields } from '../core/dify-fields.ts';
import type { DifySchema, DifyPurpose } from '../types/dify.ts';

export interface DifyConnection { baseUrl: string; apiKey: string }
const CONNECTIONS = {training:{url:'DIFY_TRAINING_BASE_URL',key:'DIFY_TRAINING_API_KEY'},evaluation:{url:'DIFY_EVALUATION_BASE_URL',key:'DIFY_EVALUATION_API_KEY'}} as const;

function getConnectionPath(purpose:DifyPurpose):string{
  return purpose==='evaluation'?join(process.cwd(),'.dify-evaluation.local.json'):join(process.cwd(),'.dify-training.local.json');
}

export function parseDifyConnection(value: unknown): DifyConnection {
  if (!isRecord(value)||typeof value.baseUrl!=='string'||typeof value.apiKey!=='string'||!value.apiKey.trim()||/[\r\n]/.test(value.apiKey)) throw new Error('请填写Dify API地址和应用密钥。');
  const address=new URL(value.baseUrl);
  if (!['https:','http:'].includes(address.protocol)||address.username||address.password||address.hash||address.search) throw new Error('Dify地址必须为不含账号密码或查询参数的HTTP/HTTPS API地址。');
  return {baseUrl:address.toString().replace(/\/+$/,''),apiKey:value.apiKey.trim()};
}

export async function readDifyConnection(purpose:DifyPurpose='training'): Promise<DifyConnection> {
  const target=CONNECTIONS[purpose];
  try {return parseDifyConnection(JSON.parse(await readFile(getConnectionPath(purpose),'utf8')));}
  catch(cause) {if (!isRecord(cause)||cause.code!=='ENOENT') throw new Error('Dify本机配置无法读取，请重新配置连接。');}
  if(!process.env[target.url]||!process.env[target.key])throw new Error(`${purpose==='evaluation'?'评测集':'训练集'}尚未配置Dify连接，请在接入设置填写独立的应用地址和密钥。`);
  return parseDifyConnection({baseUrl:process.env[target.url],apiKey:process.env[target.key]});
}

export async function saveDifyConnection(connection: DifyConnection,purpose:DifyPurpose='training'): Promise<void> {
  const path=getConnectionPath(purpose);const pending=`${path}.${randomUUID()}.tmp`;
  await writeFile(pending,JSON.stringify(connection),{mode:0o600});await rename(pending,path);
}

async function readMetadata(options: {connection: DifyConnection; endpoint: string; signal: AbortSignal}): Promise<unknown> {
  const response=await fetch(`${options.connection.baseUrl}/${options.endpoint}`,{headers:{Authorization:`Bearer ${options.connection.apiKey}`},redirect:'error',cache:'no-store',signal:options.signal});
  if (!response.ok) throw new Error(`读取Dify配置失败（HTTP ${response.status}），请核对地址和应用密钥。`);
  return response.json();
}

export async function readDifySchema(connection: DifyConnection, signal: AbortSignal,purpose:DifyPurpose='training'): Promise<DifySchema> {
  const [info,parameters]=await Promise.all([readMetadata({connection,endpoint:'info',signal}),readMetadata({connection,endpoint:'parameters',signal})]);
  if (!isRecord(info)||!['completion','workflow'].includes(String(info.mode))) throw new Error('当前训练生成支持文本生成应用或Workflow，暂不支持聊天应用。');
  const fields=parseDifyFields(parameters);
  const revision=createHash('sha256').update(JSON.stringify([purpose,connection.baseUrl,connection.apiKey,info.mode,fields])).digest('hex');
  return {name:typeof info.name==='string'?info.name:'Dify应用',mode:info.mode as DifySchema['mode'],baseUrl:connection.baseUrl,fields,revision,purpose};
}
