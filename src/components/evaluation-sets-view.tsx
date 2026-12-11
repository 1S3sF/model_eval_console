'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Download, Plus, ArrowRight } from 'lucide-react';
import { downloadDataset } from '@/adapters/download-dataset';
import { formatDate } from '@/utils/format';
import { Button, EmptyState, PageHeading } from './ui';
import { useWorkspace } from './workspace-provider';
import { EvaluationSetModal } from './evaluation-set-modal';
import { SampleTable } from './sample-table';
import s from './workspace.module.css';
import x from './extensions.module.css';
import { DifyEvaluationLauncher } from './dify-evaluation-launcher';

export const EVALUATION_SOURCE_LABELS = { knowledge: '知识库', benchmark: 'Benchmark', rewrite: '数据改写', dify:'Dify生成' } as const;

export function EvaluationSetsView() {
  const { state } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState('');
  const allSets = [...state.evaluationSets, ...state.datasets].filter(dataset=>dataset.evaluationSamples.length>0);
  const sets = allSets.filter(dataset => filter === 'all' || (filter === 'knowledge' ? ['knowledge', 'benchmark'].includes(dataset.evaluationSource?.kind ?? '') : filter === 'holdout' ? !dataset.evaluationSource : dataset.evaluationSource?.kind === filter));
  const selected = sets.find(dataset => dataset.id === selectedId) ?? sets[0];
  return <><PageHeading eyebrow="EVALUATION SETS" title="评测集管理" description="管理独立的评测标准：知识库、Benchmark，或从已有数据改写。" actions={<><DifyEvaluationLauncher/><Button variant="secondary" onClick={() => setOpen(true)}><Plus size={15} />创建演示评测集</Button></>} />
    <div className={x.sourceIntro}><BookOpen size={24} /><div><h2>同一模型，多种评测来源</h2><p>来源、改写要求与样本均独立保留；原有数据的留出评测集也可以继续使用。</p></div></div>
    <div className={x.segmented}>{[['all', '全部评测集'], ['knowledge', '知识库 / Benchmark'], ['rewrite', '数据改写'], ['holdout', '原始留出']].map(([key, title]) => <button key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setSelectedId(''); }}>{title}</button>)}</div>
    <div className={x.setGrid}>{sets.map(dataset => <button className={`${x.setCard} ${selected?.id === dataset.id ? x.setSelected : ''}`} key={dataset.id} onClick={() => setSelectedId(dataset.id)}>
      <span className={s.demoBadge}>{dataset.evaluationSource ? EVALUATION_SOURCE_LABELS[dataset.evaluationSource.kind] : '独立留出'}</span><h3>{dataset.config.topic}</h3><p>{dataset.evaluationSource?.reference ?? '生成数据时独立划分'}</p><footer><strong>{dataset.evaluationSamples.length} <small>条样本</small></strong><span>{formatDate(dataset.createdAt)}</span></footer></button>)}</div>
    {selected ? <section className={s.panel}><div className={s.panelHeader}><h2>{selected.config.topic}</h2><Button variant="secondary" onClick={() => downloadDataset(selected, 'evaluation')}><Download size={14} />导出评测集</Button></div>
      <p className={x.sourceDescription}>{selected.evaluationSource?.instructions ?? selected.config.requirements}</p><SampleTable key={selected.id} samples={selected.evaluationSamples} />
      <div className={x.panelAction}>{selected.isDemo?<Link href="/evaluations" className={s.textLink}>前往评测中心选择此演示评测集<ArrowRight size={14} /></Link>:<Link href="/evaluations" className={s.textLink}>前往评测中心发起真实评测<ArrowRight size={14} /></Link>}</div></section>
      : <EmptyState title="暂无这类评测集" description="先创建知识库 / Benchmark 评测集，或选择数据集进行改写。" icon={BookOpen} />}
    {open && <EvaluationSetModal onClose={() => setOpen(false)} />}</>;
}
