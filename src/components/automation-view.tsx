'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Play } from 'lucide-react';
import { useWorkspace } from './workspace-provider';
import { Button, PageHeading } from './ui';
import { RunProgress } from './run-progress';
import { DifyEvaluationLauncher } from './dify-evaluation-launcher';
import { R2vWorkflowView } from './r2v-workflow-view';
import s from './simple.module.css';

const TRACKS = [{ id: 'text', label: '文本评测 Workflow' }, { id: 'r2v', label: 'R2V 评测 Workflow' }] as const;

/** 自动生成页：按标签切换文本评测与 R2V 评测两条 Workflow，选中项记在地址栏 ?track=。 */
export function AutomationView() {
  const router = useRouter();
  const track = useSearchParams().get('track') === 'r2v' ? 'r2v' : 'text';
  return <><PageHeading title="自动生成" description="从业务数据到评测报告，在这里一次完成。" />
    <div className={s.tabs} role="group" aria-label="评测 Workflow">{TRACKS.map(item => <button key={item.id} type="button" aria-pressed={track === item.id}
      onClick={() => router.replace(item.id === 'r2v' ? '/dashboard?track=r2v' : '/dashboard', { scroll: false })}>{item.label}</button>)}</div>
    {track === 'r2v' ? <R2vWorkflowView /> : <TextWorkflowView />}</>;
}

function TextWorkflowView() {
  const { state, openGenerator, busy } = useWorkspace();
  const latest = state.runs.find(run=>!run.id.startsWith('demo-'));
  return <>
    <div className={s.notice}>一键全流程会真实调用两个 Dify 应用和三个模型，运行前请在接入设置完成配置。<Link href="/settings">查看接入状态 →</Link></div>
    <section className={s.hero}><span className={s.kicker}>从数据到报告</span><h2>一次设置，自动完成。</h2><p>填写主题和生成要求，得到数据集、评测集与评测报告。</p>
      <ol className={s.steps}>{['生成数据集', '生成评测集', '模型回答与评分', '生成评测报告'].map((step,index)=><li key={step}><span>{index+1}</span>{step}</li>)}</ol>
      <div className={s.actions}><Button intent="training" disabled={busy} onClick={()=>openGenerator('generate')}>生成训练数据集（Dify）<ArrowRight size={18} /></Button><DifyEvaluationLauncher/><Button variant="secondary" disabled={busy} onClick={()=>openGenerator('pipeline')}><Play size={18} />{busy?'任务运行中':'一键运行全流程'}</Button></div><p className={s.note}>训练集和评测集分别生成、分别保存。模型训练在火山方舟完成。</p>
    </section>
    <details className={s.extra}><summary>只需要其中一步？</summary><div className={s.actions}><Button variant="secondary" disabled={busy} onClick={()=>openGenerator('generate')}>只生成数据集（单次 / 批量）</Button><Link href="/evaluation_sets">单独生成评测集 →</Link></div>
      <div className={s.existing}><Link href="/evaluations">用已有评测集评测并生成报告 →</Link></div></details>
    {latest && <section className={s.latest}><h2>最近一次运行</h2><RunProgress run={latest} /></section>}
  </>;
}
