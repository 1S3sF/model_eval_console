'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Info, Sparkles } from 'lucide-react';
import { DEFAULT_DATASET_CONFIG, MAX_SAMPLE_COUNT, MIN_SAMPLE_COUNT, validateDatasetConfig } from '@/core/datasets';
import type { DatasetConfig } from '@/types/workbench';
import { Button, Modal, NumberInput } from './ui';
import { useWorkspace } from './workspace-provider';
import { DifyGeneration } from './dify-generation';
import x from './extensions.module.css';
import s from './workspace.module.css';

function DatasetFields({ config, onChange }: { config: DatasetConfig; onChange: (config: DatasetConfig) => void }) {
  const trainingCount = Math.round(config.sampleCount * config.trainRatio);
  return <div className={s.formFields}>
    <div className={s.fieldRow}><label className={s.field}>角色<input name="role" maxLength={60} value={config.role ?? ''} placeholder="例如：客服助手" onChange={event => onChange({ ...config, role: event.target.value })} /></label>
      <label className={s.field}>场景选择<input name="scenario" maxLength={60} value={config.scenario ?? ''} placeholder="例如：售后咨询" onChange={event => onChange({ ...config, scenario: event.target.value })} /></label></div>
    <label className={s.field}>数据集主题 <span className={s.required}>*</span>
      <input name="topic" autoFocus required maxLength={60} value={config.topic}
        onChange={event => onChange({ ...config, topic: event.target.value })} placeholder="例如：通用知识问答、产品使用助手" /></label>
    <label className={s.field}>生成要求 <span className={s.required}>*</span>
      <textarea name="requirements" required rows={4} maxLength={2000} value={config.requirements}
        onChange={event => onChange({ ...config, requirements: event.target.value })} placeholder="描述期望的题型、难度、回答风格和覆盖范围" /></label>
    <div className={s.fieldRow}><label className={s.field}>样本数量
      <NumberInput name="sampleCount" required min={MIN_SAMPLE_COUNT} max={MAX_SAMPLE_COUNT} step={1}
        value={Number.isNaN(config.sampleCount) ? '' : config.sampleCount}
        onChange={event => onChange({ ...config, sampleCount: event.target.valueAsNumber })} /></label>
      <label className={s.field}>训练集 / 评测集
        <select name="trainRatio" value={config.trainRatio} onChange={event => onChange({ ...config, trainRatio: Number(event.target.value) })}>
          <option value={0.8}>80% / 20%</option><option value={0.7}>70% / 30%</option><option value={0.9}>90% / 10%</option>
        </select></label></div>
    <div className={s.splitPreview}><span><i />训练集 <strong>{Number.isFinite(trainingCount) ? trainingCount : '—'}</strong> 条</span>
      <span><i />评测集 <strong>{Number.isFinite(config.sampleCount) ? config.sampleCount - trainingCount : '—'}</strong> 条</span></div>
  </div>;
}

function PipelineForm() {
  const { openGenerator, startRun, state, busy } = useWorkspace();
  const router = useRouter();
  const [config, setConfig] = useState<DatasetConfig>({ ...DEFAULT_DATASET_CONFIG });
  const [error, setError] = useState('');
  function submitGeneration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateDatasetConfig(config);
    if (validationError) { setError(validationError); return; }
    if (busy) return;
    void startRun({ kind:'pipeline', config:{...config}, model:{...state.settings.model} });
    openGenerator(null); router.push('/dashboard');
  }
  return <form onSubmit={submitGeneration}><DatasetFields config={config} onChange={setConfig}/>
    <div className={s.infoBox}><Info size={16}/><span>本次使用「{state.settings.model.name}」演示生成、推理、评分和报告，不调用真实Dify。训练在火山方舟单独完成。</span></div>
    {error&&<p role="alert" className={s.formError}>{error}</p>}
    <footer className={s.modalFooter}><span className={s.muted}>演示模式 · 不调用真实模型</span><Button type="submit" disabled={busy}><Sparkles size={16}/>开始全流程<ArrowRight size={15}/></Button></footer>
  </form>;
}

export function GeneratorModal() {
  const { generatorMode, openGenerator } = useWorkspace();
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  if (!generatorMode) return null;
  return <Modal title={generatorMode === 'pipeline' ? '一键运行全流程' : '生成数据集'} onClose={() => openGenerator(null)} wide={mode === 'batch'}
    subtitle="配置一次生成，或上传 CSV 批量生成多组数据。">
    {generatorMode !== 'pipeline' && <div className={x.segmented}><button aria-pressed={mode === 'single'} onClick={() => setMode('single')}>单次生成</button><button aria-pressed={mode === 'batch'} onClick={() => setMode('batch')}>批量生成</button></div>}
    {generatorMode === 'pipeline' ? <PipelineForm /> : <DifyGeneration batch={mode==='batch'} />}
  </Modal>;
}
