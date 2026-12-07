'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, ChevronRight, FileText, FlaskConical, Info, Layers3, Play, Settings2, ShieldCheck, Target } from 'lucide-react';
import { DIMENSIONS, PASS_THRESHOLD } from '@/core/evaluation';
import { isGenerationRun } from '@/core/tasks';
import { formatDate } from '@/utils/format';
import { Button, EmptyState, PageHeading, StatusBadge } from './ui';
import { useWorkspace } from './workspace-provider';
import { RunProgress } from './run-progress';
import s from './workspace.module.css';

function EvaluationForm() {
  const { state, startRun, busy } = useWorkspace();
  const [datasetId, setDatasetId] = useState('');
  const choices = [...state.evaluationSets, ...state.datasets].filter(dataset=>dataset.isDemo&&dataset.evaluationSamples.length>0);
  const dataset = choices.find(dataset => dataset.id === datasetId) ?? choices[0];
  function submitEvaluation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dataset && !busy) void startRun({ kind: 'evaluate', dataset, model: { ...state.settings.model } });
  }
  return <section className={`${s.panel} ${s.evaluationForm}`}><div className={s.panelHeader}><h2><FlaskConical size={18} />发起模型评测</h2><span className={s.demoBadge}>演示环境</span></div>
    <form onSubmit={submitEvaluation}><div className={s.formFields}><label className={s.field}>评测数据集
      <select aria-label="评测数据集" required disabled={!choices.length} value={dataset?.id ?? ''} onChange={event => setDatasetId(event.target.value)}>
        {!choices.length && <option value="">请先创建评测集</option>}<optgroup label="知识库 / Benchmark / 改写评测集">{state.evaluationSets.map(item => <option value={item.id} key={item.id}>{item.config.topic} · {item.evaluationSamples.length} 条</option>)}</optgroup>
        <optgroup label="数据集原始留出">{state.datasets.map(item => <option value={item.id} key={item.id}>{item.config.topic} · {item.evaluationSamples.length} 条</option>)}</optgroup></select>
      <small>来源：{dataset?.evaluationSource?.reference ?? '数据集独立留出'}。<Link href="/evaluation_sets">管理评测集 →</Link></small></label>
      <label className={s.field}>待评测模型<input aria-label="待评测模型" readOnly value={state.settings.model.name} /></label>
      <div className={s.modelConnection}><span className={s.offlineDot} /><span>尚未接入真实模型</span><Link href="/settings">配置接入<ChevronRight size={13} /></Link></div>
      <div className={s.formDivider} /><div className={s.evaluationCriteria}><strong>评测规则</strong><span>三维等权评分</span></div>
      <div className={s.criteriaChips}>{DIMENSIONS.map(dimension => <span key={dimension.key}><Check size={12} />{dimension.label}</span>)}</div>
      <p className={s.formHelp}>综合得分 ≥ {PASS_THRESHOLD} 分为通过。示例分数仅用于演示报告结构。</p></div>
      <div className={s.evaluationSubmit}><Button type="submit" disabled={busy || !dataset}><Play size={15} fill="currentColor" />{busy ? '任务运行中…' : '开始评测'}<ArrowRight size={15} /></Button></div>
    </form></section>;
}

function EvaluationGuide() {
  return <section className={`${s.panel} ${s.evaluationGuide}`}><span className={s.sectionOverline}>A CONSISTENT BENCHMARK</span><h2>用同一把尺，<br />衡量每一次进步。</h2>
    <p>保留独立评测集，在模型迭代后重复运行，观察回答质量的变化。</p>
    <div>{DIMENSIONS.map(dimension => <section key={dimension.key}><span style={{ color: dimension.color, background: `${dimension.color}0d` }}><Target size={17} /></span>
      <div><h3>{dimension.label}</h3><p>{dimension.description}</p></div></section>)}</div>
    <div className={s.guideFoot}><ShieldCheck size={15} />模型训练在火山方舟单独完成</div>
  </section>;
}

function EvaluationHistory() {
  const { state, startRun, busy } = useWorkspace();
  const runs = state.runs.filter(run => !isGenerationRun(run.kind));
  return <section className={`${s.panel} ${s.historyPanel}`}><div className={s.panelHeader}><h2>评测记录<span className={s.countBadge}>{runs.length}</span></h2><span className={s.muted}>保存在当前浏览器</span></div>
    {runs.length ? <div className={s.tableScroll}><table className={s.taskTable}><thead><tr><th>评测任务</th><th>模型</th><th>状态</th><th>创建时间</th><th>操作</th></tr></thead>
      <tbody>{runs.map(run => <tr key={run.id}><td><div className={s.taskName}><span className={`${s.tableIcon} ${s.blue}`}><FlaskConical size={16} /></span><div><strong>{run.title}</strong><span>{run.kind === 'pipeline' ? '全流程运行' : '独立模型评测'} · 演示</span></div></div></td>
        <td className={s.mutedText}>{'model' in run.request ? run.request.model.name : '—'}</td><td><StatusBadge status={run.status} /></td><td className={s.dateCell}>{formatDate(run.createdAt)}</td>
        <td>{run.reportId ? <Link href={`/reports/${run.reportId}`} className={s.textLink}>查看报告<ChevronRight size={13} /></Link>
          : run.status === 'failed' || run.status === 'interrupted' ? <button className={s.textLink} disabled={busy} onClick={() => void startRun(run.request)}>重新运行<ArrowRight size={13} /></button>
            : <span className={s.muted}>处理中</span>}</td></tr>)}</tbody></table></div>
      : <EmptyState title="还没有评测记录" description="选择一个评测集，开始你的第一次评测。" icon={FlaskConical} />}
  </section>;
}

export function EvaluationsView() {
  const { state } = useWorkspace();
  const latestRun = state.runs.find(run => !isGenerationRun(run.kind));
  const showProgress = latestRun && (!latestRun.id.startsWith('demo-'));
  return <><PageHeading eyebrow="EVALUATIONS" title="评测中心" description="选择评测集与模型，发现表现，也发现改进的方向。"
    actions={<Link href="/settings" className={`${s.button} ${s.secondary}`}><Settings2 size={16} />模型接入设置</Link>} />
    {showProgress && <RunProgress run={latestRun} />}
    <div className={s.evaluationGrid}><EvaluationForm /><EvaluationGuide /></div>
    <div className={s.subtleNote}><Info size={14} />当前演示模型回答、样本评分和报告整理流程；不会发起真实 API 请求。</div><EvaluationHistory />
  </>;
}
