import { parseDifySamples } from '../core/dify-training.ts';
import { buildDifyInputs } from '../core/dify-request.ts';
import { readDifyConnection, readDifySchema, type DifyConnection } from './dify-connection.ts';
import { isRecord } from '../utils/guards.ts';
import type { DatasetConfig } from '../types/workbench.ts';

export async function generateDifyChunk(options: {config: DatasetConfig; count: number; offset: number; excluded: string[]; signal: AbortSignal; connection?:DifyConnection}) {
  const purpose=options.config.purpose==='evaluation'?'evaluation':'training';
  const connection = options.connection ?? await readDifyConnection(purpose);
  const schema = await readDifySchema(connection,options.signal,purpose);
  const inputs = buildDifyInputs({...options,schema});
  const response = await fetch(`${connection.baseUrl}/${schema.mode==='workflow'?'workflows/run':'completion-messages'}`, {method:'POST', redirect:'error', signal:options.signal,
    headers:{Authorization:`Bearer ${connection.apiKey}`,'Content-Type':'application/json'}, body:JSON.stringify({
      inputs,response_mode:'blocking',user:'evalstudio-training',
    })});
  if (!response.ok) throw new Error(`Dify调用失败（HTTP ${response.status}），请检查应用密钥、额度和输入配置。`);
  const result: unknown = await response.json();
  if (!isRecord(result)) throw new Error('Dify未返回有效结果。');
  const workflow = schema.mode==='workflow';
  if(workflow&&(!isRecord(result.data)||result.data.status!=='succeeded'))throw new Error('Dify工作流未成功完成，请检查工作流运行记录。');
  const outputs = isRecord(result.data)&&isRecord(result.data.outputs)?result.data.outputs:{};
  const answer:unknown=workflow?outputs[options.config.dify?.outputField??'text']:result.answer;
  const text=typeof answer==='string'?answer:Array.isArray(answer)?JSON.stringify(answer):'';
  if(!text)throw new Error('Dify未返回可解析的训练数据文本，请核对输出字段及JSON格式。');
  return {samples:parseDifySamples(text,options.count,purpose),messageId:typeof result.message_id === 'string' ? result.message_id : typeof result.workflow_run_id==='string'?result.workflow_run_id:''};
}
