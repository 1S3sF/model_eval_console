'use client';
import { useState } from 'react';
import { saveModelEndpoint } from '@/adapters/model-endpoint-client';
import type { ModelPurpose } from '@/types/model-endpoint';
import { useModelEndpoint } from './use-model-endpoint';
import { Button } from './ui';
import s from './workspace.module.css';

const PLACEHOLDERS: Record<ModelPurpose, string> = {
  target: 'https://ark.cn-beijing.volces.com/api/v3', judge: 'https://你的裁判模型服务/v1', writer: 'https://你的报告模型服务/v1',
};

/** 模型连接表单：保存前服务端会实际调用一次模型，密钥只存本机服务端，不回传浏览器。 */
export function ModelEndpointSettings({ purpose }: { purpose: ModelPurpose }) {
  const { endpoint, error, setEndpoint } = useModelEndpoint(purpose);
  const [draft, setDraft] = useState({ name: '', baseUrl: '', modelId: '', apiKey: '' });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ text: '', failed: false });
  function startEditing() {
    setDraft({ name: endpoint?.name ?? '', baseUrl: endpoint?.baseUrl ?? '', modelId: endpoint?.modelId ?? '', apiKey: '' });
    setEditing(true); setMessage({ text: '', failed: false });
  }
  async function testAndSave() {
    setSaving(true); setMessage({ text: '', failed: false });
    try {
      const saved = await saveModelEndpoint(purpose, draft);
      setEndpoint(saved); setEditing(false);
      setMessage({ text: `测试成功并已保存：${saved.name}。`, failed: false });
    } catch (cause) { setMessage({ text: cause instanceof Error ? cause.message : '保存失败。', failed: true }); }
    finally { setSaving(false); }
  }
  const field = (key: keyof typeof draft) => ({ value: draft[key], disabled: saving,
    onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value }) });
  return <div>
    <p className={s.formHelp}>{error || (!endpoint ? '读取当前配置中…' : endpoint.configured
      ? `当前：${endpoint.name}${endpoint.modelId ? ` · ${endpoint.modelId}` : ''} · ${endpoint.baseUrl}` : '尚未配置。')}</p>
    {!editing ? <Button type="button" variant="secondary" disabled={!endpoint} onClick={startEditing}>{endpoint?.configured ? '修改连接' : '填写连接'}</Button>
      : <><div className={s.formFields}>
        <label className={s.field}>接入地址<input type="url" placeholder={PLACEHOLDERS[purpose]} {...field('baseUrl')} /></label>
        <label className={s.field}>模型标识 / 接入点 ID<input placeholder="例如 ep-2026xxxx" {...field('modelId')} /></label>
        <label className={s.field}>显示名称<input placeholder="报告中显示，例如 客服模型 v3" {...field('name')} /></label>
        <label className={s.field}>API Key<input type="password" autoComplete="off" placeholder={endpoint?.configured ? '留空则沿用已保存的密钥' : ''} {...field('apiKey')} /></label>
      </div>
        <p className={s.formHelp}>保存前会实际调用一次模型（可能产生少量费用），成功后才替换旧连接。密钥只保存在本机服务端，不会回传浏览器。</p>
        <Button type="button" disabled={saving || !draft.baseUrl.trim()} onClick={() => void testAndSave()}>{saving ? '测试中…' : '测试并保存'}</Button>{' '}
        <Button type="button" variant="secondary" disabled={saving} onClick={() => setEditing(false)}>取消</Button></>}
    {message.text && <p role={message.failed ? 'alert' : 'status'} className={message.failed ? s.formError : s.formHelp}>{message.text}</p>}
  </div>;
}
