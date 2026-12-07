'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { DifySchema } from '@/types/dify';
import { createDifyDefaults, validateDifyForm } from '@/core/dify-fields';
import { validateDifyTraining } from '@/core/dify-training';
import { DifyDynamicFields, DifyFieldMapping } from './dify-dynamic-fields';
import { Button, NumberInput } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';

export function DifyTrainingForm({schema,onStarted}:{schema:DifySchema;onStarted?:()=>void}){
  const {startRun,openGenerator,busy}=useWorkspace();const router=useRouter();const evaluation=schema.purpose==='evaluation';
  const [form,setForm]=useState(()=>createDifyDefaults(schema));const [topic,setTopic]=useState('');const [requirements,setRequirements]=useState('回答准确完整，不虚构事实，覆盖不同情况。');const [count,setCount]=useState(10);const [error,setError]=useState('');
  function submit(event:FormEvent){
    event.preventDefault();const config={topic,requirements,sampleCount:count,trainRatio:evaluation?0:1,dify:form,...(evaluation?{purpose:'evaluation' as const}:{})};
    try{validateDifyForm(schema,form);const message=validateDifyTraining(config);if(message)throw new Error(message);if(busy)return;void startRun({kind:'generate',source:'dify',config});openGenerator(null);onStarted?.();router.push(evaluation?'/results/evaluation':'/results/datasets');}
    catch(cause){setError(cause instanceof Error?cause.message:'请检查输入。');}
  }
  return <form onSubmit={submit} noValidate><DifyFieldMapping schema={schema} form={form} onChange={setForm}/><DifyDynamicFields schema={schema} form={form} onChange={setForm}/>
    <div className={s.formFields} style={{marginTop:24}}><label className={s.field}>{evaluation?'评测集名称':'训练集主题'}<input name="topic" maxLength={60} required value={topic} onChange={event=>setTopic(event.target.value)}/></label><label className={s.field}>生成要求<textarea name="requirements" maxLength={2000} rows={3} required value={requirements} onChange={event=>setRequirements(event.target.value)}/></label><label className={s.field}>样本数量（{evaluation?'1':'10'}–100条）<NumberInput name="sampleCount" min={evaluation?1:10} max={100} step={1} value={Number.isNaN(count)?'':count} onChange={event=>setCount(event.target.valueAsNumber)}/></label></div>
    <p className={s.formHelp}>输入项由当前Dify应用自动读取。调用可能产生费用；输出必须为question、{evaluation?'reference_answer':'answer'}、category问答JSON，校验通过后保存为{evaluation?'评测集':'训练集'}。</p>{error&&<p className={s.formError} role="alert">{error}</p>}
    <footer className={s.modalFooter}><span className={s.muted}>{evaluation?'仅生成评测题和参考答案，不进入演示评分':'仅生成训练数据，不进入演示评测'}</span><Button intent={evaluation?'evaluation':'training'} type="submit" disabled={busy||schema.fields.some(field=>field.type==='unsupported')}>开始生成</Button></footer>
  </form>;
}
