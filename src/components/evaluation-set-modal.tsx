'use client';
import { useState, type FormEvent } from 'react';
import { createDemoEvaluationSet } from '@/adapters/demo-evaluation-set';
import type { EvaluationSource } from '@/types/workbench';
import { Button, Modal, NumberInput } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';
import x from './extensions.module.css';

export function EvaluationSetModal({ onClose }: { onClose: () => void }) {
  const { state, addEvaluationSet, notify } = useWorkspace();
  const [kind, setKind] = useState<EvaluationSource['kind']>('knowledge');
  const [name, setName] = useState('知识库问答评测集');
  const [reference, setReference] = useState('');
  const [datasetId, setDatasetId] = useState(state.datasets[0]?.id ?? '');
  const [count, setCount] = useState(10);
  const [instructions, setInstructions] = useState('覆盖关键知识点、不同问法和复杂场景，提供明确参考答案。');
  const [error, setError] = useState('');
  function submitSet(event: FormEvent) {
    event.preventDefault();
    const dataset = state.datasets.find(item => item.id === datasetId);
    try {
      const source = { kind, reference: kind === 'rewrite' ? dataset?.config.topic ?? '' : reference,
        instructions, ...(kind === 'rewrite' ? { sourceDatasetId: datasetId } : {}) };
      addEvaluationSet(createDemoEvaluationSet({ name, count, source, dataset }));
      notify('演示评测集已创建，可在评测中心单独选择。', 'success'); onClose();
    } catch (cause) { setError(cause instanceof Error ? cause.message : '创建失败。'); }
  }
  return <Modal title="创建评测集" subtitle="先确定来源，再交由 Dify 工具生成或改写。" onClose={onClose}><form onSubmit={submitSet}>
    <div className={x.segmented}><button type="button" aria-pressed={kind !== 'rewrite'} onClick={() => setKind('knowledge')}>知识库 / Benchmark</button><button type="button" aria-pressed={kind === 'rewrite'} onClick={() => setKind('rewrite')}>根据数据集改写</button></div>
    <div className={s.formFields}><label className={s.field}>评测集名称<input name="evaluationName" value={name} maxLength={60} required onChange={event => setName(event.target.value)} /></label>
      {kind === 'rewrite' ? <label className={s.field}>来源数据集<select aria-label="改写来源数据集" required value={datasetId} onChange={event => setDatasetId(event.target.value)}>{state.datasets.map(dataset => <option key={dataset.id} value={dataset.id}>{dataset.config.topic} · {dataset.trainingSamples.length} 条训练样本</option>)}</select><small>只改写训练样本，保留原始评测集；演示以换问法模板展示，不代表真实语义改写。</small></label>
        : <><label className={s.field}>来源类型<select value={kind} onChange={event => setKind(event.target.value === 'benchmark' ? 'benchmark' : 'knowledge')}><option value="knowledge">Dify 知识库</option><option value="benchmark">Benchmark</option></select></label>
          <label className={s.field}>{kind === 'knowledge' ? '知识库名称 / ID' : 'Benchmark 名称 / 版本'}<input name="evaluationReference" required maxLength={160} value={reference} onChange={event => setReference(event.target.value)} placeholder={kind === 'knowledge' ? '例如：产品知识库 / dataset-id' : '例如：通用问答基准 · v1（示例）'} /></label></>}
      <label className={s.field}>评测样本数<NumberInput name="evaluationCount" min={1} max={1000} required value={count} onChange={event => setCount(event.target.valueAsNumber)} /></label>
      <label className={s.field}>生成 / 改写要求<textarea required rows={3} value={instructions} onChange={event => setInstructions(event.target.value)} /></label></div>
    <div className={s.infoBox}>此处预设来源管理与样本预览。当前生成演示样本，尚未读取真实知识库或下载外部 Benchmark。</div>
    {error && <p role="alert" className={s.formError}>{error}</p>}<footer className={s.modalFooter}><span className={s.muted}>Dify 工具接入预留</span><Button type="submit">创建演示评测集</Button></footer>
  </form></Modal>;
}
