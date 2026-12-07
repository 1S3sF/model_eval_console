'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { DifySchema } from '@/types/dify';
import type { DatasetConfig } from '@/types/workbench';
import { createDifyDefaults } from '@/core/dify-fields';
import { buildDifyCsv, parseDifyCsv } from '@/adapters/dify-csv';
import { downloadText } from '@/adapters/download-text';
import { DifyFieldMapping } from './dify-dynamic-fields';
import { Button } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';

export function DifyBatchForm({schema,onStarted}:{schema:DifySchema;onStarted?:()=>void}){
  const {startRun,openGenerator,busy}=useWorkspace();const router=useRouter();
  const [form,setForm]=useState(()=>createDifyDefaults(schema));const [configs,setConfigs]=useState<DatasetConfig[]>([]);const [filename,setFilename]=useState('');const [error,setError]=useState('');
  async function loadCsv(file?:File){setConfigs([]);setError('');if(!file)return;try{if(file.size>1024*1024)throw new Error('CSV不能超过1MB。');setConfigs(parseDifyCsv({content:await file.text(),schema,form}));setFilename(file.name);}catch(cause){setError(cause instanceof Error?cause.message:'读取CSV失败。');}}
  function startBatch(){if(!configs.length||busy)return;void startRun({kind:'batch',source:'dify',configs,filename});openGenerator(null);onStarted?.();router.push(schema.purpose==='evaluation'?'/results/evaluation':'/results/datasets');}
  return <div><DifyFieldMapping schema={schema} form={form} onChange={next=>{setForm(next);setConfigs([]);}}/>
    <p className={s.formHelp}>先选择字段对应关系，再下载模板。CSV按变量名生成列；$topic为主题，$requirements为要求，$samples为条数，$schema用于核对应用版本。布尔值填写true或false。</p>
    <Button variant="secondary" disabled={!form.instructionField||schema.fields.some(field=>field.type==='unsupported')} onClick={()=>downloadText({content:buildDifyCsv(schema,form),filename:'Dify当前应用批量模板.csv',contentType:'text/csv;charset=utf-8'})}>下载当前字段CSV模板</Button>
    <label className={s.field} style={{marginTop:24}}>上传填写后的CSV<input key={`${form.instructionField}:${form.countField}:${form.outputField}`} type="file" accept=".csv,text/csv" aria-label="上传动态CSV" onChange={event=>void loadCsv(event.target.files?.[0])}/></label>
    <div className={s.tableScroll}><table className={s.sampleTable}><thead><tr><th>主题</th><th>条数</th><th>输入字段</th></tr></thead><tbody>{configs.map((config,index)=><tr key={index}><td>{config.topic}</td><td>{config.sampleCount}</td><td>{schema.fields.map(field=>`${field.label}: ${field.variable===form.countField?'自动填写':String(config.dify?.inputs[field.variable]??'')}`).join('；')}</td></tr>)}</tbody></table></div>
    {error&&<p role="alert" className={s.formError}>{error}</p>}<footer className={s.modalFooter}><span>{configs.length}组任务 · 真实调用可能产生费用</span><Button intent={schema.purpose==='evaluation'?'evaluation':'training'} disabled={!configs.length||busy} onClick={startBatch}>开始批量生成</Button></footer>
  </div>;
}
