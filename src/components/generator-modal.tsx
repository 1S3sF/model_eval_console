'use client';

import { useState } from 'react';
import { Modal } from './ui';
import { useWorkspace } from './workspace-provider';
import { DifyGeneration } from './dify-generation';
import { LivePipelineForm } from './live-pipeline-form';
import x from './extensions.module.css';

export function GeneratorModal() {
  const { generatorMode, openGenerator } = useWorkspace();
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  if (!generatorMode) return null;
  return <Modal title={generatorMode === 'pipeline' ? '一键运行全流程' : '生成数据集'} onClose={() => openGenerator(null)} wide={mode === 'batch' || generatorMode === 'pipeline'}
    subtitle={generatorMode === 'pipeline' ? '一次设置，依次生成训练集、评测集，完成评测并撰写报告。' : '配置一次生成，或上传 CSV 批量生成多组数据。'}>
    {generatorMode !== 'pipeline' && <div className={x.segmented}><button aria-pressed={mode === 'single'} onClick={() => setMode('single')}>单次生成</button><button aria-pressed={mode === 'batch'} onClick={() => setMode('batch')}>批量生成</button></div>}
    {generatorMode === 'pipeline' ? <LivePipelineForm /> : <DifyGeneration batch={mode==='batch'} />}
  </Modal>;
}
