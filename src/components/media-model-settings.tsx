'use client';
import { useState } from 'react';
import { saveMediaModel, type MediaModelDraft } from '@/adapters/media-model-client';
import { findMediaPreset, listPresetsFor } from '@/core/media-presets';
import type { MediaModelPurpose, MediaModelTemplate } from '@/types/media-model';
import { useMediaModel } from './use-media-model';
import { Button } from './ui';
import s from './workspace.module.css';
import x from './extensions.module.css';

type TextKey = Exclude<keyof MediaModelTemplate, 'pollIntervalSeconds' | 'imageTransport' | 'resultFormat' | 'downloadWithHeaders'>;
const TEXT_FIELDS: { key: TextKey; label: string; multiline?: boolean }[] = [
  { key: 'submitUrl', label: '提交地址' }, { key: 'headers', label: '请求头模板（JSON）', multiline: true },
  { key: 'body', label: '请求体模板（JSON）', multiline: true }, { key: 'imageItem', label: '单张图片模板（JSON，可用 {{image}} {{index}}）', multiline: true },
  { key: 'taskIdPath', label: '任务 ID 字段（留空 = 同步接口）' }, { key: 'pollUrl', label: '查询地址（可用 {{taskId}}）' },
  { key: 'statusPath', label: '状态字段' }, { key: 'successValues', label: '成功状态值（逗号分隔）' }, { key: 'failureValues', label: '失败状态值（逗号分隔）' },
  { key: 'errorPath', label: '失败原因字段' }, { key: 'resultPath', label: '结果字段' }, { key: 'resultUrlTemplate', label: '结果下载地址模板（可用 {{taskId}} {{result}}）' },
];

function TemplateEditor({ template, disabled, onChange }: { template: MediaModelTemplate; disabled: boolean; onChange: (template: MediaModelTemplate) => void }) {
  const update = (patch: Partial<MediaModelTemplate>) => onChange({ ...template, ...patch });
  return <details className={x.templateEditor}><summary>接口模板（高级，选预设后通常只需核对）</summary><div className={s.formFields}>
    {TEXT_FIELDS.map(({ key, label, multiline }) => <label key={key} className={s.field}>{label}{multiline
      ? <textarea value={template[key]} disabled={disabled} spellCheck={false} onChange={event => update({ [key]: event.target.value })} />
      : <input value={template[key]} disabled={disabled} spellCheck={false} onChange={event => update({ [key]: event.target.value })} />}</label>)}
    <label className={s.field}>参考图传递方式<select value={template.imageTransport} disabled={disabled} onChange={event => update({ imageTransport: event.target.value as MediaModelTemplate['imageTransport'] })}>
      <option value="data_url">data URL（data:image/...;base64,...）</option><option value="base64">纯 base64</option><option value="url">公网链接（本机图片不可用）</option></select></label>
    <label className={s.field}>结果格式<select value={template.resultFormat} disabled={disabled} onChange={event => update({ resultFormat: event.target.value as MediaModelTemplate['resultFormat'] })}>
      <option value="url">下载链接</option><option value="base64">base64 内容</option></select></label>
    <label className={s.field}>查询间隔（秒）<input type="number" min={2} max={60} value={template.pollIntervalSeconds} disabled={disabled} onChange={event => update({ pollIntervalSeconds: Number(event.target.value) })} /></label>
    <label className={x.checkField}><input type="checkbox" checked={template.downloadWithHeaders} disabled={disabled} onChange={event => update({ downloadWithHeaders: event.target.checked })} />下载结果时带上请求头（结果地址需要鉴权时勾选）</label>
  </div></details>;
}

function createDraft(purpose: MediaModelPurpose, presetId: string): MediaModelDraft {
  const preset = findMediaPreset(presetId) ?? listPresetsFor(purpose)[0];
  return { name: '', modelId: '', presetId: preset.id, apiKey: '', template: { ...preset.template } };
}

/** 视频 / 图片模型的通用接入表单：选预设、填密钥，必要时改模板；保存只校验结构，不调用模型。 */
export function MediaModelSettings({ purpose }: { purpose: MediaModelPurpose }) {
  const { model, error, setModel } = useMediaModel(purpose);
  const [draft, setDraft] = useState<MediaModelDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ text: '', failed: false });
  const preset = draft ? findMediaPreset(draft.presetId) : undefined;
  function startEditing() {
    setMessage({ text: '', failed: false });
    setDraft(model?.configured ? { name: model.name, modelId: model.modelId, presetId: model.presetId, apiKey: '', template: model.template } : createDraft(purpose, listPresetsFor(purpose)[0].id));
  }
  async function save() {
    if (!draft) return;
    setSaving(true); setMessage({ text: '', failed: false });
    try { const saved = await saveMediaModel(purpose, draft); setModel(saved); setDraft(null); setMessage({ text: `已保存：${saved.name}。可到“自动生成 → R2V 评测 Workflow”试生成验证。`, failed: false }); }
    catch (cause) { setMessage({ text: cause instanceof Error ? cause.message : '保存失败。', failed: true }); }
    finally { setSaving(false); }
  }
  const text = (key: 'name' | 'modelId' | 'apiKey') => ({ value: draft?.[key] ?? '', disabled: saving,
    onChange: (event: { target: { value: string } }) => draft && setDraft({ ...draft, [key]: event.target.value }) });
  return <div>
    <p className={s.formHelp}>{error || (!model ? '读取当前配置中…' : model.configured
      ? `当前：${model.name}${model.modelId ? ` · ${model.modelId}` : ''} · ${findMediaPreset(model.presetId)?.label ?? '自定义'}${model.hasApiKey ? '' : ' · 未填密钥'}` : '尚未配置。')}</p>
    {!draft ? <Button type="button" variant="secondary" disabled={!model} onClick={startEditing}>{model?.configured ? '修改连接' : '填写连接'}</Button>
      : <><div className={s.formFields}>
        <label className={s.field}>接入方式<select value={draft.presetId} disabled={saving} onChange={event => setDraft({ ...createDraft(purpose, event.target.value), name: draft.name, modelId: draft.modelId, apiKey: draft.apiKey })}>
          {listPresetsFor(purpose).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className={s.field}>模型标识<input placeholder={preset?.modelPlaceholder} {...text('modelId')} /></label>
        <label className={s.field}>显示名称<input placeholder="报告中显示，例如 R2V 模型 v2" {...text('name')} /></label>
        <label className={s.field}>API Key<input type="password" autoComplete="off" placeholder={model?.configured && model.hasApiKey ? '留空则沿用已保存的密钥' : '没有可留空'} {...text('apiKey')} /></label>
      </div>
        {preset && <p className={s.formHelp}>{preset.note}</p>}
        <TemplateEditor template={draft.template} disabled={saving} onChange={template => setDraft({ ...draft, template })} />
        <p className={s.formHelp}>保存只检查模板格式，不会调用模型；密钥只保存在本机服务端。视频生成费用较高，请到试生成里先“预览请求”再实际生成。</p>
        <Button type="button" disabled={saving} onClick={() => void save()}>{saving ? '保存中…' : '保存'}</Button>{' '}
        <Button type="button" variant="secondary" disabled={saving} onClick={() => setDraft(null)}>取消</Button></>}
    {message.text && <p role={message.failed ? 'alert' : 'status'} className={message.failed ? s.formError : s.formHelp}>{message.text}</p>}
  </div>;
}
