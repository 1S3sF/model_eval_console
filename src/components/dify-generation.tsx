'use client';
import type { DifyPurpose } from '@/types/dify';
import { useDifySchema } from './use-dify-schema';
import { DifyTrainingForm } from './dify-training-form';
import { DifyBatchForm } from './dify-batch-form';
import { Button } from './ui';
import s from './workspace.module.css';

export function DifyGeneration({batch,purpose='training',onStarted}:{batch:boolean;purpose?:DifyPurpose;onStarted?:()=>void}){
  const {schema,loading,error,reload}=useDifySchema(purpose);
  return <div><div className={s.infoBox}>{loading?'正在读取Dify输入字段…':schema?`${schema.name} · 已读取${schema.fields.length}个字段`:'未读取到Dify配置'}<Button type="button" variant="secondary" disabled={loading} onClick={()=>void reload()}>重新读取字段</Button></div>
    {error&&<p className={s.formError} role="alert">{error} 请到接入设置更换Dify连接。</p>}
    {schema&&!loading&&(batch?<DifyBatchForm key={schema.revision} schema={schema} onStarted={onStarted}/>:<DifyTrainingForm key={schema.revision} schema={schema} onStarted={onStarted}/>)}
  </div>;
}
