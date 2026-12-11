'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, CircleAlert, Sparkles } from 'lucide-react';
import { createDifyDefaults, validateDifyForm } from '@/core/dify-fields';
import { PASS_THRESHOLD } from '@/core/evaluation';
import { buildPipelineRequest, PIPELINE_RATIOS, splitPipelineCount, type PipelineDraft } from '@/core/pipeline';
import type { DifySchema } from '@/types/dify';
import type { ModelEndpointInfo } from '@/types/model-endpoint';
import { DifyDynamicFields, DifyFieldMapping } from './dify-dynamic-fields';
import { useDifySchema } from './use-dify-schema';
import { useModelEndpoint } from './use-model-endpoint';
import { Button, NumberInput } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';
import x from './extensions.module.css';

const DEFAULT_TOTAL = 50;

function Readiness({ items }: { items: { label: string; ready: boolean; detail: string }[] }) {
  return <ul style={{ listStyle: 'none', display: 'grid', gap: 8, margin: '4px 0 20px' }}>{items.map(item => <li key={item.label} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
    {item.ready ? <CheckCircle2 size={15} color="#2f9e44" /> : <CircleAlert size={15} color="#c92a2a" />}<strong>{item.label}</strong><span className={s.muted}>{item.detail}</span></li>)}</ul>;
}

/** 读取两个 Dify 应用和三个模型的配置状态，全部就绪才显示表单。 */
export function LivePipelineForm() {
  const training = useDifySchema('training'); const evaluation = useDifySchema('evaluation');
  const target = useModelEndpoint('target'); const judge = useModelEndpoint('judge'); const writer = useModelEndpoint('writer');
  const dify = (label: string, state: typeof training) => ({ label, ready: Boolean(state.schema),
    detail: state.loading ? '读取中…' : state.schema ? `${state.schema.name} · ${state.schema.fields.length} 个字段` : state.error });
  const model = (label: string, state: typeof target) => ({ label, ready: Boolean(state.endpoint?.configured),
    detail: state.error || (state.endpoint?.configured ? state.endpoint.name : state.endpoint ? '尚未配置' : '读取中…') });
  const items = [dify('训练数据 Dify', training), dify('评测集 Dify', evaluation), model('被测模型', target), model('裁判模型', judge), model('报告撰写模型', writer)];
  const ready = items.every(item => item.ready);
  return <div><Readiness items={items} />
    {!ready && <p className={s.formHelp}>以上连接全部就绪后才能运行。<Link href="/settings" className={s.textLink}>前往接入设置<ArrowRight size={13} /></Link></p>}
    {ready && training.schema && evaluation.schema && target.endpoint && <PipelineFields key={`${training.schema.revision}-${evaluation.schema.revision}`}
      trainingSchema={training.schema} evaluationSchema={evaluation.schema} target={target.endpoint} />}
  </div>;
}

function DifySection({ title, schema, form, onChange }: { title: string; schema: DifySchema; form: PipelineDraft['training']; onChange: (form: PipelineDraft['training']) => void }) {
  return <details style={{ border: '1px solid #e2e7f0', borderRadius: 8, padding: 16, marginTop: 16 }}><summary style={{ cursor: 'pointer', fontSize: 15 }}>{title} · {schema.name}（点击填写应用输入）</summary>
    <DifyFieldMapping schema={schema} form={form} onChange={onChange} /><DifyDynamicFields schema={schema} form={form} onChange={onChange} /></details>;
}

function PipelineFields({ trainingSchema, evaluationSchema, target }: { trainingSchema: DifySchema; evaluationSchema: DifySchema; target: ModelEndpointInfo }) {
  const { startRun, openGenerator, busy } = useWorkspace(); const router = useRouter();
  const [draft, setDraft] = useState<PipelineDraft>(() => ({ topic: '', requirements: '回答准确完整，不虚构事实，覆盖不同情况。', total: DEFAULT_TOTAL,
    trainRatio: PIPELINE_RATIOS[0], passThreshold: PASS_THRESHOLD, training: createDifyDefaults(trainingSchema), evaluation: createDifyDefaults(evaluationSchema) }));
  const [error, setError] = useState('');
  const counts = splitPipelineCount(draft.total, draft.trainRatio);
  const update = (patch: Partial<PipelineDraft>) => setDraft({ ...draft, ...patch });
  function submit(event: FormEvent) {
    event.preventDefault();
    try {
      validateDifyForm(trainingSchema, draft.training); validateDifyForm(evaluationSchema, draft.evaluation);
      const request = buildPipelineRequest(draft, { name: target.name, baseUrl: target.baseUrl, modelId: target.modelId });
      if (busy) return;
      void startRun(request); openGenerator(null); router.push('/dashboard');
    } catch (cause) { setError(cause instanceof Error ? cause.message : '请检查输入。'); }
  }
  return <form onSubmit={submit} noValidate><div className={s.formFields}>
    <label className={s.field}>主题 <span className={s.required}>*</span><input name="topic" required maxLength={60} value={draft.topic} placeholder="例如：售后客服问答" onChange={event => update({ topic: event.target.value })} /></label>
    <label className={s.field}>生成要求 <span className={s.required}>*</span><textarea name="requirements" required rows={3} maxLength={2000} value={draft.requirements} onChange={event => update({ requirements: event.target.value })} /></label>
    <div className={s.fieldRow}><label className={s.field}>总样本数<NumberInput name="total" min={11} step={1} value={Number.isNaN(draft.total) ? '' : draft.total} onChange={event => update({ total: event.target.valueAsNumber })} /></label>
      <label className={s.field}>训练集 / 评测集<select name="trainRatio" value={draft.trainRatio} onChange={event => update({ trainRatio: Number(event.target.value) })}>
        {PIPELINE_RATIOS.map(ratio => <option key={ratio} value={ratio}>{Math.round(ratio * 100)}% / {Math.round((1 - ratio) * 100)}%</option>)}</select></label>
      <label className={s.field}>通过线<NumberInput name="passThreshold" min={0} max={100} step={1} value={Number.isNaN(draft.passThreshold) ? '' : draft.passThreshold} onChange={event => update({ passThreshold: event.target.valueAsNumber })} /></label></div>
    <div className={s.splitPreview}><span><i />训练集 <strong>{Number.isFinite(counts.training) ? counts.training : '—'}</strong> 条</span><span><i />评测集 <strong>{Number.isFinite(counts.evaluation) ? counts.evaluation : '—'}</strong> 条</span></div></div>
    <DifySection title="训练数据 Dify" schema={trainingSchema} form={draft.training} onChange={training => update({ training })} />
    <DifySection title="评测集 Dify" schema={evaluationSchema} form={draft.evaluation} onChange={evaluation => update({ evaluation })} />
    <p className={x.pipelineNote}>依次运行：训练 Dify 生成训练集 → 评测 Dify 生成评测集（与本次训练题去重）→ 被测模型「{target.name}」回答 → 裁判打分 → 报告撰写。每组最多 100 条；会产生 Dify 和模型调用费用，失败不自动重试，已生成的数据集会保留。</p>
    {error && <p role="alert" className={s.formError}>{error}</p>}
    <footer className={s.modalFooter}><span className={s.muted}>真实调用 · 训练在火山方舟单独完成</span><Button type="submit" disabled={busy}><Sparkles size={16} />开始全流程<ArrowRight size={15} /></Button></footer>
  </form>;
}
