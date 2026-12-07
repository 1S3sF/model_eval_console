'use client';
import { useState, type DragEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Download, FileSpreadsheet, Play, UploadCloud } from 'lucide-react';
import { BATCH_CSV_TEMPLATE, parseGenerationCsv } from '@/adapters/csv-generation';
import { downloadText } from '@/adapters/download-text';
import type { DatasetConfig } from '@/types/workbench';
import { Button } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';
import x from './extensions.module.css';

export function BatchGeneration() {
  const { startRun, openGenerator, busy } = useWorkspace();
  const router = useRouter();
  const [configs, setConfigs] = useState<DatasetConfig[]>([]);
  const [filename, setFilename] = useState('');
  const [error, setError] = useState('');
  const [live, setLive] = useState(true);
  async function loadCsv(file?: File) {
    setConfigs([]); setFilename(''); setError('');
    if (!file) return;
    try {
      if (!file.name.toLowerCase().endsWith('.csv') || file.size > 1024 * 1024) throw new Error('请选择不超过 1MB 的 UTF-8 CSV 文件。');
      setConfigs(parseGenerationCsv(await file.text())); setFilename(file.name);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'CSV 读取失败。'); }
  }
  function dropCsv(event: DragEvent<HTMLLabelElement>) { event.preventDefault(); void loadCsv(event.dataTransfer.files[0]); }
  function startBatch() {
    if (!configs.length || busy) return;
    void startRun({ kind: 'batch', configs:configs.map(config=>({...config,trainRatio:live?1:0.8})), filename,...(live?{source:'dify' as const}:{}) }); openGenerator(null); router.push('/results/datasets');
  }
  return <div><label className={s.field}>生成方式<select aria-label="批量生成方式" value={live?'dify':'demo'} onChange={event=>setLive(event.target.value==='dify')}><option value="dify">Dify真实生成训练集</option><option value="demo">演示生成</option></select></label><label className={x.uploadZone} onDragOver={event => event.preventDefault()} onDrop={dropCsv}>
    <UploadCloud size={28} /><strong>{filename || '拖入 CSV 文件，或点击浏览'}</strong><span>每行生成一组数据集 · 最多 50 组 · UTF-8 编码</span>
    <input type="file" accept=".csv,text/csv" aria-label="上传批量生成 CSV" onChange={event => void loadCsv(event.target.files?.[0])} /></label>
    <button className={`${s.textLink} ${x.templateLink}`} onClick={() => downloadText({ content: BATCH_CSV_TEMPLATE, filename: '数据生成批量模板.csv', contentType: 'text/csv;charset=utf-8' })}><Download size={14} />下载 CSV 模板</button>
    <div className={x.batchPreview}><h3><FileSpreadsheet size={15} />{configs.length ? `${configs.length} 组任务 · 共 ${configs.reduce((sum, config) => sum + config.sampleCount, 0)} 条样本` : 'CSV 文件结构'}</h3>
      <div className={s.tableScroll}><table className={s.taskTable}><thead><tr><th>角色</th><th>条数</th><th>场景选择</th><th>主题</th></tr></thead><tbody>
        {configs.length ? configs.map((config, index) => <tr key={index}><td>{config.role}</td><td>{config.sampleCount}</td><td>{config.scenario}</td><td>{config.topic}</td></tr>)
          : <tr><td>客服助手</td><td>20</td><td>生活</td><td>产品售后问答（可选列）</td></tr>}</tbody></table></div></div>
    {error && <p role="alert" className={s.formError}>{error}</p>}
    <div className={s.infoBox}>{live?'真实调用Dify，可能产生费用。场景必须为校园、职场或生活，每组10–100条，全部用于训练，不划分评测集。':'演示模式按80% / 20%划分，不调用Dify。'}生成要求可在CSV中逐行填写。</div>
    <footer className={s.modalFooter}><span className={s.muted}>批次中每组数据均可单独预览、导出</span><Button disabled={!configs.length || busy} onClick={startBatch}><Play size={14} />开始批量生成</Button></footer>
  </div>;
}
