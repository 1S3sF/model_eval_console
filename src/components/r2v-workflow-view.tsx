'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { getMediaFileUrl, previewMediaGeneration, uploadMediaImage } from '@/adapters/media-model-client';
import { MAX_REFERENCE_IMAGES } from '@/core/media-request';
import type { MediaGenerationInput, MediaModelPurpose } from '@/types/media-model';
import { useMediaModel } from './use-media-model';
import { useMediaTask, type MediaTaskView } from './use-media-task';
import { Button, NumberInput } from './ui';
import s from './workspace.module.css';
import x from './extensions.module.css';

const PURPOSE_LABELS: Record<MediaModelPurpose, string> = { video: '视频生成模型', image: '参考图生成模型' };

function ReferenceImages({ ids, disabled, onChange }: { ids: string[]; disabled: boolean; onChange: (ids: string[]) => void }) {
  const [error, setError] = useState('');
  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    try {
      const room = MAX_REFERENCE_IMAGES - ids.length;
      const uploaded = await Promise.all([...files].slice(0, room).map(uploadMediaImage));
      onChange([...ids, ...uploaded]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : '图片上传失败。'); }
  }
  return <div className={x.referenceImages}><span>参考图（{ids.length}/{MAX_REFERENCE_IMAGES}）</span><div>
    {ids.map((id, index) => <figure key={id}><img src={getMediaFileUrl(id)} alt={`参考图 ${index + 1}`} />
      <button type="button" aria-label={`移除参考图 ${index + 1}`} disabled={disabled} onClick={() => onChange(ids.filter(item => item !== id))}><X size={14} /></button></figure>)}
    {ids.length < MAX_REFERENCE_IMAGES && <label className={x.imageAdd}><ImagePlus size={20} />添加<input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={disabled}
      onChange={event => { void addFiles(event.target.files); event.target.value = ''; }} /></label>}
  </div>{error && <p role="alert" className={s.formError}>{error}</p>}</div>;
}

function TaskResult({ view }: { view: MediaTaskView }) {
  if (view.phase === 'idle') return null;
  if (view.phase === 'submitting') return <p role="status" className={s.formHelp}>正在提交…</p>;
  if (view.status === 'running') return <p role="status" className={s.formHelp}>生成中，任务 ID：{view.taskId}。视频通常需要 1–5 分钟，请保持页面打开。</p>;
  if (view.status === 'failed') return <p role="alert" className={s.formError}>{view.error}</p>;
  const url = getMediaFileUrl(view.mediaId);
  return <div className={x.mediaResult}><p className={s.formHelp}>已生成并保存到本机 media 目录：{view.mediaId}</p>
    {view.mediaType.startsWith('video/') ? <video src={url} controls /> : <img src={url} alt="生成结果" />}</div>;
}

function TryGeneration({ intervals }: { intervals: Record<MediaModelPurpose, number> }) {
  const [purpose, setPurpose] = useState<MediaModelPurpose>('video');
  const [input, setInput] = useState<MediaGenerationInput>({ prompt: '', imageIds: [] });
  const [preview, setPreview] = useState({ text: '', failed: false });
  const task = useMediaTask(purpose);
  async function showPreview() {
    try { setPreview({ text: JSON.stringify(await previewMediaGeneration(purpose, input), null, 2), failed: false }); }
    catch (cause) { setPreview({ text: cause instanceof Error ? cause.message : '预览失败。', failed: true }); }
  }
  return <section className={`${s.panel} ${x.r2vPanel}`}><h2>试生成</h2><p className={s.formHelp}>用一段提示词和参考图验证接入是否正确。先“预览请求”核对发出的内容（不调用模型），再实际生成；结果会下载保存到本机。</p>
    <div className={x.purposeSwitch} role="group" aria-label="生成类型">{(['video', 'image'] as const).map(item => <button key={item} type="button" aria-pressed={purpose === item} disabled={task.busy} onClick={() => setPurpose(item)}>{PURPOSE_LABELS[item]}</button>)}</div>
    <label className={s.field}>提示词<textarea value={input.prompt} disabled={task.busy} placeholder="例如：图1中的女孩在海边奔跑，镜头缓慢跟随" onChange={event => setInput({ ...input, prompt: event.target.value })} /></label>
    <ReferenceImages ids={input.imageIds} disabled={task.busy} onChange={imageIds => setInput({ ...input, imageIds })} />
    {purpose === 'video' && <div className={s.fieldRow}><label className={s.field}>时长（秒，可选）<NumberInput min={1} max={60} value={input.duration ?? ''} disabled={task.busy} onChange={event => setInput({ ...input, duration: event.target.value ? Number(event.target.value) : undefined })} /></label>
      <label className={s.field}>画面比例（可选）<input value={input.ratio ?? ''} placeholder="例如 16:9" disabled={task.busy} onChange={event => setInput({ ...input, ratio: event.target.value })} /></label></div>}
    <p className={s.formHelp}>时长、比例只在接口模板里写了 {'{{duration}}'} / {'{{ratio}}'} 时才会发送。</p>
    <div className={x.r2vActions}><Button type="button" variant="secondary" disabled={task.busy || !input.prompt.trim()} onClick={() => void showPreview()}>预览请求</Button>
      <Button type="button" disabled={task.busy || !input.prompt.trim()} onClick={() => void task.start(input, intervals[purpose])}>{task.busy ? '生成中…' : '实际生成（会产生费用）'}</Button></div>
    {preview.text && (preview.failed ? <p role="alert" className={s.formError}>{preview.text}</p> : <pre className={x.requestPreview}>{preview.text}</pre>)}
    <TaskResult view={task.view} />
  </section>;
}

/** R2V 评测 Workflow：当前提供模型接入状态与试生成，用于验证通用接入壳子。 */
export function R2vWorkflowView() {
  const video = useMediaModel('video'); const image = useMediaModel('image');
  const status = (state: typeof video) => state.error || (!state.model ? '读取中…' : state.model.configured ? `已配置 · ${state.model.name}` : '未配置');
  const interval = (state: typeof video) => state.model?.configured ? state.model.template.pollIntervalSeconds : 10;
  return <><section className={`${s.panel} ${x.r2vPanel}`}><h2>模型接入</h2><ul className={x.r2vReadiness}>
    <li><strong>视频生成模型</strong><span>{status(video)}</span></li><li><strong>参考图生成模型</strong><span>{status(image)}</span></li></ul>
    <Link href="/settings" className={`${s.button} ${s.secondary}`}>到接入设置配置</Link></section>
    <TryGeneration intervals={{ video: interval(video), image: interval(image) }} /></>;
}
