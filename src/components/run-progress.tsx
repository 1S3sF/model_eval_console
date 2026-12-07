'use client';

import Link from 'next/link';
import { Check, ChevronRight, LoaderCircle, RotateCcw } from 'lucide-react';
import { getRunProgress, getRunStages, getRunDataPurpose, isGenerationRun, RUN_LABELS, STAGE_LABELS } from '@/core/tasks';
import { formatDate } from '@/utils/format';
import type { WorkflowRun } from '@/types/workbench';
import { Button, StatusBadge } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';

function StageTrack({ run }: { run: WorkflowRun }) {
  const stages = getRunStages(run.kind);
  const activeIndex = stages.indexOf(run.stage);
  return <div className={s.stageTrack}>{stages.map((stage, index) => {
    const complete = run.status === 'succeeded' || index < activeIndex;
    const active = index === activeIndex && run.status === 'running';
    return <div key={stage} className={`${s.stageItem} ${complete ? s.stageComplete : ''} ${active ? s.stageActive : ''}`}>
      <span className={s.stageNumber}>{complete ? <Check size={16} /> : active ? <LoaderCircle size={16} className={s.spin} /> : index + 1}</span>
      <div><strong>{STAGE_LABELS[stage]}</strong><span>{complete ? '已完成' : active ? '进行中'
        : index === activeIndex && run.status !== 'running' ? '已停止' : '等待执行'}</span></div>
      {index < stages.length - 1 && <span className={s.stageConnector} />}</div>;
  })}</div>;
}

export function RunProgress({ run }: { run: WorkflowRun }) {
  const { startRun, busy } = useWorkspace();
  const failed = run.status === 'failed' || run.status === 'interrupted';
  return <section className={`${s.panel} ${s.progressPanel}`} aria-label="任务进度">
    <div className={s.panelHeader}><div><span className={s.sectionOverline}>WORKFLOW RUN</span>
      <h2>{RUN_LABELS[run.kind]}<StatusBadge status={run.status} /></h2></div>
      <span className={s.muted}>{formatDate(run.createdAt)}</span></div>
    <StageTrack run={run} />
    <div className={s.runProgressLine}><span>{run.status === 'running'
      ? `${STAGE_LABELS[run.stage]}中${run.kind === 'batch' ? ` · ${run.completed} / ${run.total} 组` : run.stage === 'infer' ? ` · ${run.completed} / ${run.total} 条` : '…'}`
      : run.status === 'succeeded' ? '流程已完成，所有产物已保存到当前工作空间。' : run.error}</span><b>{getRunProgress(run)}%</b></div>
    <div className={s.progressBar} role="progressbar" aria-valuenow={getRunProgress(run)} aria-valuemin={0} aria-valuemax={100} aria-label="任务完成进度">
      <span style={{ width: `${getRunProgress(run)}%` }} /></div>
    <div className={s.runFooter}><span><span className={s.statusDot} />{run.title} · {run.isDemo?'演示任务':'Dify真实生成'}</span>
      {run.reportId && <Link href={`/reports/${run.reportId}`} className={s.textLink}>查看评测报告<ChevronRight size={14} /></Link>}
      {isGenerationRun(run.kind) && run.status === 'succeeded' && <Link href={getRunDataPurpose(run.request)==='evaluation'?'/results/evaluation':'/results/datasets'} className={s.textLink}>{getRunDataPurpose(run.request)==='evaluation'?'查看评测集':'查看数据集'}<ChevronRight size={14} /></Link>}
      {failed && <Button variant="secondary" disabled={busy} onClick={() => void startRun(run.request)}><RotateCcw size={14} />重新运行</Button>}</div>
  </section>;
}
