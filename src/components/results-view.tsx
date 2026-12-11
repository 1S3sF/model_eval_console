'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { Dataset } from '@/types/workbench';
import { downloadDataset } from '@/adapters/download-dataset';
import { useWorkspace } from './workspace-provider';
import { Button, Modal, PageHeading } from './ui';
import { SampleTable } from './sample-table';
import { RunProgress } from './run-progress';
import { DifyEvaluationLauncher } from './dify-evaluation-launcher';
import { getRunDataPurpose, isGenerationRun } from '@/core/tasks';
import s from './simple.module.css';

export function ResultsView({ category = 'reports' }: { category?: 'datasets' | 'evaluation' | 'reports' }) {
  const {state,openGenerator,busy}=useWorkspace();
  const tab = category;
  const [selected,setSelected]=useState<Dataset|null>(null);
  const samples=tab==='evaluation'?[...state.evaluationSets,...state.datasets].filter(dataset=>dataset.evaluationSamples.length>0):state.datasets;
  const latest=state.runs.find(run=>isGenerationRun(run.kind)&&getRunDataPurpose(run.request)===(tab==='evaluation'?'evaluation':'training'));
  return <><PageHeading title={tab==='datasets'?'数据集':tab==='evaluation'?'评测集':'评测报告'} description="查看生成内容，按需下载数据或打开报告。" actions={tab==='evaluation'?<DifyEvaluationLauncher/>:tab==='datasets'?<Button intent="training" disabled={busy} onClick={()=>openGenerator('generate')}>＋ 生成训练数据集</Button>:undefined}/>
    {tab!=='reports'&&<section className={s.categoryHint} data-kind={tab==='datasets'?'training':'evaluation'}><strong>{tab==='datasets'?'训练数据 · 金橙色':'评测数据 · 绿色'}</strong><p>{tab==='datasets'?'点击右上方按钮生成训练数据，支持单次生成和CSV批量生成。':'独立生成评测题与参考答案，支持动态字段和CSV批量生成。'}</p></section>}
    {(tab==='datasets'||tab==='evaluation')&&latest&&<RunProgress run={latest} />}
    <div className={s.list}>{tab==='reports'?state.reports.map(report=><section className={s.item} key={report.id}><div><h2>{report.topic}</h2><p>{report.metrics.sampleCount} 条评测 · {report.isDemo ? '演示报告' : '真实评测'}</p></div><Link href={`/reports/${report.id}`}>查看报告 →</Link></section>):samples.map(dataset=><section className={s.item} key={dataset.id}><div><h2>{dataset.config.topic}</h2><p>{dataset.trainingSamples.length} 条训练数据 · {dataset.evaluationSamples.length} 条评测数据 · {dataset.generation?.mode==='batch'?'批量生成':'单次生成'} · {dataset.isDemo?'演示':'Dify生成 · 待复核'}</p></div><div><Button variant="secondary" onClick={()=>setSelected(dataset)}>查看内容</Button><Button variant="secondary" onClick={()=>downloadDataset(dataset,tab==='evaluation'?'evaluation':'train')}>下载 {tab==='evaluation'?'评测集':'训练集'}</Button></div></section>)}</div>
    {(tab==='reports'?state.reports.length:samples.length)===0&&<section className={s.extra}>还没有生成结果。<Link href="/dashboard">去自动生成 →</Link></section>}
    {selected&&<Modal title={selected.config.topic} subtitle={selected.isDemo?"演示数据，可浏览题目并导出。":tab==='evaluation'?"Dify生成的评测题及参考答案，请复核事实准确性和评测独立性。":"Dify生成的训练数据，请抽样复核事实准确性后用于训练。"} onClose={()=>setSelected(null)} wide>{tab==='evaluation'?<><SampleTable samples={selected.evaluationSamples} /><Button variant="secondary" onClick={()=>downloadDataset(selected,'evaluation')}>下载评测集</Button></>:<><details open><summary>训练数据（{selected.trainingSamples.length} 条）</summary><SampleTable samples={selected.trainingSamples} /><Button variant="secondary" onClick={()=>downloadDataset(selected,'train')}>下载训练集</Button></details><details><summary>评测数据（{selected.evaluationSamples.length} 条）</summary><SampleTable samples={selected.evaluationSamples} /><Button variant="secondary" onClick={()=>downloadDataset(selected,'evaluation')}>下载评测集</Button></details></>}</Modal>}
  </>;
}
