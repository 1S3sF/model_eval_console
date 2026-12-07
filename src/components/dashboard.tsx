'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, ChevronRight, Database, FileText,
  FlaskConical, Layers3, Plus, ScanLine, Sparkles, Target, TrendingUp, Zap } from 'lucide-react';
import { isGenerationRun, RUN_LABELS } from '@/core/tasks';
import type { EvaluationReport, RunKind, WorkflowRun } from '@/types/workbench';
import { formatDate, formatNumber } from '@/utils/format';
import { Button, EmptyState, PageHeading, StatusBadge } from './ui';
import { useWorkspace } from './workspace-provider';
import { DimensionBars } from './dimension-bars';
import s from './workspace.module.css';

function WorkflowIllustration() {
  const steps = [{ icon: Database, label: '数据生成', subtitle: 'DATASET' },
    { icon: ScanLine, label: '模型评测', subtitle: 'EVALUATION' },
    { icon: FileText, label: '评测报告', subtitle: 'REPORT' }];
  return <div className={s.heroIllustration} aria-hidden="true"><div className={s.illustrationGrid} />
    <span className={s.illustrationCaption}><span /> ONE CONNECTED WORKFLOW</span>
    <div className={s.illustrationSteps}>{steps.map((step, index) => <div className={s.illustrationUnit} key={step.label}>
      <div className={s.illustrationNode}><step.icon size={24} strokeWidth={1.6} /><span><Check size={9} /></span></div>
      <strong>{step.label}</strong><small>{step.subtitle}</small>
      {index < steps.length - 1 && <div className={s.illustrationConnector}><i /><ChevronRight size={14} /></div>}</div>)}</div>
  </div>;
}

function WelcomeCard() {
  const { openGenerator, busy } = useWorkspace();
  return <section className={s.welcomeCard}><div className={s.welcomeContent}>
    <span className={s.welcomeEyebrow}><span /> MODEL EVALUATION, SIMPLIFIED</span>
    <h2>让模型的每一次进步，<br className={s.heroBreak} />清晰可见<span>。</span></h2>
    <p>连接数据生成、模型评测与报告，让想法走向可衡量的结果。</p>
    <div className={s.welcomeActions}><Button disabled={busy} onClick={() => openGenerator('pipeline')}><Sparkles size={16} />一键运行全流程<ArrowRight size={15} /></Button>
      <span>一次配置，串起完整评测流程</span></div>
  </div><WorkflowIllustration /></section>;
}

function DashboardStats() {
  const { state } = useWorkspace();
  const latest = state.reports[0];
  const previous = state.reports[1];
  const delta = latest && previous ? latest.metrics.overall - previous.metrics.overall : null;
  const cards = [
    { label: '数据集', value: state.datasets.length, unit: '组', icon: Database, tone: 'blue',
      footer: `${formatNumber(state.datasets.reduce((sum, dataset) => sum + dataset.evaluationSamples.length, 0))} 条独立评测样本` },
    { label: '训练样本', value: state.datasets.reduce((sum, dataset) => sum + dataset.trainingSamples.length, 0),
      unit: '条', icon: Layers3, tone: 'violet', footer: '已划分 · 支持 JSONL 导出' },
    { label: '评测任务', value: state.runs.filter(run => !isGenerationRun(run.kind)).length, unit: '次', icon: FlaskConical,
      tone: 'teal', footer: `${state.reports.length} 次完成并生成报告` },
    { label: '最近综合得分', value: latest ? latest.metrics.overall.toFixed(1) : '—', unit: '/ 100',
      icon: Target, tone: 'orange', footer: delta === null ? '运行一次评测，查看模型表现' : `较上次 ${delta >= 0 ? '+' : ''}${delta.toFixed(1)} 分` },
  ];
  return <div className={s.statsGrid}>{cards.map(card => <section className={s.statCard} key={card.label}>
    <div className={s.statTop}><span>{card.label}</span><span className={`${s.statIcon} ${s[card.tone]}`}><card.icon size={17} /></span></div>
    <div className={s.statValue}>{typeof card.value === 'number' ? formatNumber(card.value) : card.value}<small>{card.unit}</small></div>
    <div className={`${s.statFoot} ${card.tone === 'orange' && delta !== null && delta >= 0 ? s.positive : ''}`}>
      {card.tone === 'orange' && delta !== null && (delta >= 0 ? <TrendingUp size={13} /> : <ArrowDownRight size={13} />)}{card.footer}</div>
  </section>)}</div>;
}

function ScoreChart({ reports }: { reports: EvaluationReport[] }) {
  const gradientId = useId().replaceAll(':', '');
  const recent = reports.slice(0, 6).reverse();
  const left = 35;
  const right = 535;
  const top = 12;
  const bottom = 148;
  const points = recent.map((report, index) => ({
    x: recent.length === 1 ? (left + right) / 2 : left + index * (right - left) / (recent.length - 1),
    y: bottom - report.metrics.overall / 100 * (bottom - top), report,
  }));
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  return <svg viewBox="0 0 565 178" className={s.scoreChart} role="img" aria-label="最近六次演示评测的综合得分走势">
    <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4263eb" stopOpacity=".14" /><stop offset="100%" stopColor="#4263eb" stopOpacity="0" /></linearGradient></defs>
    {[0, 25, 50, 75, 100].map(score => { const y = bottom - score / 100 * (bottom - top);
      return <g key={score}><line x1={left} x2={right} y1={y} y2={y} stroke="#edf0f5" strokeDasharray="4 4" />
        <text x={left - 12} y={y + 4} textAnchor="end" fontSize="10" fill="#9aa2b2">{score}</text></g>; })}
    {points.length > 1 && <path d={`${path} L ${points.at(-1)?.x} ${bottom} L ${points[0].x} ${bottom} Z`} fill={`url(#${gradientId})`} />}
    <path d={path} fill="none" stroke="#4263eb" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    {points.map((point, index) => <g key={point.report.id}><circle cx={point.x} cy={point.y} r={index === points.length - 1 ? 5 : 3.5} fill="white" stroke="#4263eb" strokeWidth="2">
      <title>{point.report.model.name}：{point.report.metrics.overall.toFixed(1)} 分</title></circle>
      <text x={point.x} y={bottom + 22} textAnchor="middle" fontSize="10" fill="#9aa2b2">{formatDate(point.report.createdAt, false)}</text>
      {index === points.length - 1 && <text x={point.x} y={point.y - 13} textAnchor="middle" fontSize="11" fontWeight="600" fill="#4263eb">{point.report.metrics.overall.toFixed(1)}</text>}</g>)}
  </svg>;
}

function PerformancePanel() {
  const { state } = useWorkspace();
  return <section className={`${s.panel} ${s.performancePanel}`}><div className={s.panelHeader}>
    <h2>评测表现<span className={s.panelSubtitle}>每一次迭代，都有迹可循</span></h2><span className={s.chartRange}>近 6 次评测</span></div>
    {state.reports.length ? <><div className={s.chartLegend}><span /><span>综合得分</span><span className={s.muted}>· 演示任务</span></div><ScoreChart reports={state.reports} /></>
      : <EmptyState title="等待第一次评测" description="完成评测后，这里会显示得分趋势。" icon={TrendingUp} />}</section>;
}

function DimensionsPanel() {
  const { state } = useWorkspace();
  const report = state.reports[0];
  return <section className={`${s.panel} ${s.dimensionsPanel}`}><div className={s.panelHeader}><h2>评分维度</h2><span className={s.neutralPill}>等权评分</span></div>
    {report ? <><DimensionBars report={report} /><div className={s.dimensionFoot}><Target size={14} />基于最近一次演示评测<span>{report.metrics.sampleCount} 条样本</span></div></>
      : <p className={s.panelEmptyText}>完成评测后展示各维度得分。</p>}</section>;
}

function TaskRow({ run }: { run: WorkflowRun }) {
  const { startRun, busy } = useWorkspace();
  const Icon = isGenerationRun(run.kind) ? Database : FlaskConical;
  return <tr><td><div className={s.taskName}><span className={`${s.tableIcon} ${run.kind === 'pipeline' ? s.violet : s.blue}`}><Icon size={16} /></span>
    <div><strong>{run.title}</strong><span>{run.id.startsWith('demo-') ? '预置示例任务' : `RUN-${run.id.slice(0, 6).toUpperCase()}`}</span></div></div></td>
    <td><span className={s.mutedText}>{RUN_LABELS[run.kind]}</span></td><td><StatusBadge status={run.status} /></td><td className={s.dateCell}>{formatDate(run.createdAt)}</td>
    <td>{run.status === 'failed' || run.status === 'interrupted'
      ? <button className={s.textLink} disabled={busy} onClick={() => void startRun(run.request)}>重新运行<ArrowRight size={13} /></button>
      : run.reportId ? <Link className={s.textLink} href={`/reports/${run.reportId}`}>查看报告<ChevronRight size={13} /></Link>
      : <Link className={s.textLink} href={isGenerationRun(run.kind) ? '/datasets' : '/evaluations'}>查看详情<ChevronRight size={13} /></Link>}</td></tr>;
}

function RecentTasks() {
  const { state } = useWorkspace();
  const [filter, setFilter] = useState<RunKind | 'all'>('all');
  const runs = state.runs.filter(run => filter === 'all' || run.kind === filter).slice(0, 4);
  return <section className={`${s.panel} ${s.recentPanel}`}><div className={s.panelHeader}><h2>最近任务<span className={s.countBadge}>{state.runs.length}</span></h2>
    <select className={s.compactSelect} aria-label="筛选任务类型" value={filter} onChange={event => setFilter(event.target.value as RunKind | 'all')}>
      <option value="all">全部任务</option><option value="generate">单次生成</option><option value="batch">批量生成</option><option value="evaluate">模型评测</option><option value="pipeline">全流程运行</option></select></div>
    {runs.length ? <div className={s.tableScroll}><table className={s.taskTable}><thead><tr><th>任务名称</th><th>任务类型</th><th>状态</th><th>创建时间</th><th>操作</th></tr></thead>
      <tbody>{runs.map(run => <TaskRow run={run} key={run.id} />)}</tbody></table></div>
      : <EmptyState title="暂无这类任务" description="可以通过快捷操作发起一个新任务。" />}</section>;
}

function QuickActions() {
  const { openGenerator, busy } = useWorkspace();
  return <section className={`${s.panel} ${s.quickPanel}`}><div className={s.panelHeader}><h2>快捷操作</h2><Zap size={16} className={s.muted} /></div>
    <div className={s.quickActions}><button disabled={busy} onClick={() => openGenerator('generate')}><span className={`${s.quickIcon} ${s.blue}`}><Database size={19} /></span>
      <span><strong>生成数据集</strong><small>从一个主题，构建高质量样本</small></span><ArrowUpRight size={17} /></button>
      <Link href="/evaluations"><span className={`${s.quickIcon} ${s.violet}`}><FlaskConical size={19} /></span><span><strong>发起模型评测</strong><small>用独立评测集，衡量模型表现</small></span><ArrowUpRight size={17} /></Link>
      <Link href="/reports"><span className={`${s.quickIcon} ${s.teal}`}><FileText size={19} /></span><span><strong>查看评测报告</strong><small>发现不足，找到下一步方向</small></span><ArrowUpRight size={17} /></Link></div>
    <Link href="/settings" className={s.quickFoot}>准备好接入你的模型了吗？<span>接入设置 <ArrowRight size={13} /></span></Link>
  </section>;
}

export function Dashboard() {
  const { openGenerator, busy } = useWorkspace();
  return <><PageHeading eyebrow="OVERVIEW" title="工作台" description="从数据到评测，让每一步都有据可循。"
    actions={<Button variant="secondary" disabled={busy} onClick={() => openGenerator('generate')}><Plus size={16} />生成数据集</Button>} />
    <WelcomeCard /><DashboardStats /><div className={s.dashboardGrid}><PerformancePanel /><DimensionsPanel /><RecentTasks /><QuickActions /></div>
  </>;
}
