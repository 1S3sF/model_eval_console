'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Database, Download, FileCheck2, Info, Layers3, Plus, ShieldCheck } from 'lucide-react';
import { downloadDataset } from '@/adapters/download-dataset';
import { formatDate, formatNumber } from '@/utils/format';
import type { Dataset, SampleSplit } from '@/types/workbench';
import { Button, DemoBadge, EmptyState, PageHeading } from './ui';
import { useWorkspace } from './workspace-provider';
import { RunProgress } from './run-progress';
import { SampleTable } from './sample-table';
import { isGenerationRun } from '@/core/tasks';
import x from './extensions.module.css';
import s from './workspace.module.css';

function DatasetSummary({ dataset }: { dataset: Dataset }) {
  return <section className={`${s.panel} ${s.datasetSummary}`}><div className={s.datasetIdentity}>
    <span className={`${s.largeIcon} ${s.blue}`}><Database size={24} strokeWidth={1.6} /></span>
    <div><h2>{dataset.config.topic}{dataset.isDemo?<DemoBadge />:<span className={s.demoBadge}>Dify生成 · 待复核</span>}</h2><p>创建于 {formatDate(dataset.createdAt)}<span>·</span>{dataset.config.sampleCount} 条样本<span>·</span>{dataset.generation?.mode === 'batch' ? `批量生成 · 第 ${dataset.generation.row} 行` : '单次生成'}</p>
      {dataset.generation?.mode === 'batch' && <p>来源：{dataset.generation.filename} · 批次 {dataset.generation.batchId?.slice(0, 6)}</p>}</div>
    <span className={s.neutralPill}><ShieldCheck size={13} />独立划分</span></div>
    <div className={s.datasetNumbers}><div><span>训练样本</span><strong>{formatNumber(dataset.trainingSamples.length)}<small>条</small></strong></div>
      <div><span>评测样本</span><strong>{formatNumber(dataset.evaluationSamples.length)}<small>条</small></strong></div>
      <div><span>覆盖题型</span><strong>{new Set([...dataset.trainingSamples, ...dataset.evaluationSamples].map(sample => sample.category)).size}<small>类</small></strong></div>
      <div className={s.datasetSplit}><div><span><i />训练集 {Math.round(dataset.trainingSamples.length / dataset.config.sampleCount * 100)}%</span><span><i />评测集 {Math.round(dataset.evaluationSamples.length / dataset.config.sampleCount * 100)}%</span></div>
        <div className={s.splitBar}><span style={{ width: `${dataset.trainingSamples.length / dataset.config.sampleCount * 100}%` }} /><span /></div></div></div>
  </section>;
}

function DatasetNotes({ dataset }: { dataset: Dataset }) {
  return <div className={s.datasetNotes}><section className={s.panel}><h3><FileCheck2 size={16} />生成要求</h3>
    <p>{dataset.config.requirements}</p></section><section className={s.panel}><h3><ShieldCheck size={16} />保持评测独立</h3>
    <p>训练集用于模型微调；评测集保留用于验证，避免将评测答案混入训练数据。</p>
    <Link href="/evaluations" className={s.textLink}>使用评测集评测<ArrowRight size={14} /></Link></section></div>;
}

export function DatasetsView() {
  const { state, openGenerator, busy } = useWorkspace();
  const [selectedId, setSelectedId] = useState('');
  const [split, setSplit] = useState<SampleSplit>('train');
  const [filter, setFilter] = useState('all');
  const newestId = state.datasets[0]?.id;
  useEffect(() => { setSelectedId(newestId ?? ''); setFilter('all'); }, [newestId]);
  const filtered = state.datasets.filter(dataset => filter === 'all' || (dataset.generation?.mode ?? 'single') === filter);
  const dataset = filtered.find(dataset => dataset.id === selectedId) ?? filtered[0];
  const activeRun = state.runs.find(run => run.status === 'running' && isGenerationRun(run.kind));
  return <><PageHeading eyebrow="DATASETS" title="数据中心" description="构建训练数据，保留独立评测，让每一次迭代有据可依。"
    actions={<Button disabled={busy} onClick={() => openGenerator('generate')}><Plus size={16} />生成数据集</Button>} />
    {activeRun && <RunProgress run={activeRun} />}
    <div className={x.segmented}>{[['all', '全部数据'], ['single', '单次生成'], ['batch', '批量生成']].map(([key, title]) => <button key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setSelectedId(''); }}>{title}<span>{state.datasets.filter(item => key === 'all' || (item.generation?.mode ?? 'single') === key).length}</span></button>)}</div>
    {!dataset ? <EmptyState title="暂无这类数据集" description="填写单次配置，或上传 CSV 批量生成数据。"
      action={<Button onClick={() => openGenerator('generate')} disabled={busy}><Plus size={16} />生成数据集</Button>} />
      : <><div className={s.sectionToolbar}><label className={s.datasetSelect}><Database size={16} /><select aria-label="选择数据集" value={dataset.id} onChange={event => setSelectedId(event.target.value)}>
        {filtered.map(item => <option value={item.id} key={item.id}>{item.config.topic} · {item.generation?.mode === 'batch' ? '批量' : '单次'} · {formatDate(item.createdAt)}</option>)}</select></label>
        <span className={s.muted}>共 {filtered.length} 组数据集</span></div><DatasetSummary dataset={dataset} />
        <section className={`${s.panel} ${s.datasetTablePanel}`}><div className={s.tabsToolbar}><div className={s.tabs} role="tablist" aria-label="数据集划分">
          <button role="tab" aria-selected={split === 'train'} className={split === 'train' ? s.tabActive : ''} onClick={() => setSplit('train')}><Layers3 size={15} />训练集<span>{dataset.trainingSamples.length}</span></button>
          <button role="tab" aria-selected={split === 'evaluation'} className={split === 'evaluation' ? s.tabActive : ''} onClick={() => setSplit('evaluation')}><FileCheck2 size={15} />评测集<span>{dataset.evaluationSamples.length}</span></button></div>
          <Button variant="secondary" onClick={() => downloadDataset(dataset, split)}><Download size={15} />导出 JSONL</Button></div>
          <SampleTable key={`${dataset.id}-${split}`} samples={split === 'train' ? dataset.trainingSamples : dataset.evaluationSamples} />
        </section><div className={s.subtleNote}><Info size={14} />{dataset.isDemo?'演示样本用于展示数据结构，不代表真实生成。':'Dify生成数据已完成结构和去重检查，事实准确性仍需人工复核。'}</div><DatasetNotes dataset={dataset} /></>}
  </>;
}
