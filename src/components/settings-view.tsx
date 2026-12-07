'use client';
import Link from 'next/link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, Bot, Database, FileText, Info, LibraryBig, Save, type LucideIcon } from 'lucide-react';
import { validateSettings } from '@/core/settings';
import type { ConnectionSettings, ModelConnection } from '@/types/workbench';
import { Button, PageHeading } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';
import x from './extensions.module.css';
import { DifyConnectionSettings } from './dify-connection-settings';

function ConnectionCard({ title, description, icon: Icon, status, children }: {
  title: string; description: string; icon: LucideIcon; status: string; children: ReactNode;
}) {
  return <details className={`${s.panel} ${x.settingsConnection}`}><summary><span><Icon size={21} /></span>
    <div><h2>{title}</h2><p>{description}</p></div><small>{status}</small></summary>
    <div className={x.settingsConnectionBody}>{children}</div></details>;
}

function DifySettings({ purpose }: { purpose: 'dataset' | 'evaluation' }) {
  const evaluation=purpose==='evaluation';
  return <ConnectionCard icon={evaluation?LibraryBig:Database} title={evaluation?'评测集生成 · Dify':'数据集生成 · Dify'} description="独立接入应用，自动读取字段并适配单次表单和批量模板。" status="动态字段接入"><DifyConnectionSettings purpose={evaluation?'evaluation':'training'}/></ConnectionCard>;
}

function WriterSettings({ writer, onChange }: { writer: ModelConnection; onChange: (model: ModelConnection) => void }) {
  return <ConnectionCard icon={FileText} title="报告撰写模型" description="根据评分与评测结果编写报告，独立于聊天模型。" status={writer.baseUrl ? '资料已填写 · 尚未接通' : '尚未接通'}>
    <label className={s.field}>报告模型接入地址<input name="writerBaseUrl" type="url" value={writer.baseUrl} onChange={event => onChange({ ...writer, baseUrl: event.target.value })} placeholder="https://你的报告模型服务/v1" /></label>
    <details className={x.connectionExtra}><summary>补充设置（需要时填写）</summary><div className={s.formFields}>
      <label className={s.field}>显示名称<input name="writerName" value={writer.name} onChange={event => onChange({ ...writer, name: event.target.value })} /></label>
      <label className={s.field}>模型标识<input name="writerModelId" value={writer.modelId} onChange={event => onChange({ ...writer, modelId: event.target.value })} /></label></div></details>
    <div className={s.infoBox}>这里保存后续报告编写的连接资料。报告结构和 Markdown 导出可直接在报告中心使用，真实模型撰写仍待联调。</div>
    <Link href="/reports" className={s.textLink}>前往报告中心<ArrowRight size={13} /></Link>
  </ConnectionCard>;
}

export function SettingsView() {
  const { state, saveSettings, saveReportSettings, notify } = useWorkspace();
  const [settings, setSettings] = useState<ConnectionSettings>(state.settings);
  const [writer, setWriter] = useState<ModelConnection>({ ...state.reportSettings.writer });
  const [error, setError] = useState('');
  const dirty = JSON.stringify(settings) !== JSON.stringify(state.settings) || JSON.stringify(writer) !== JSON.stringify(state.reportSettings.writer);
  function saveConnections(event: FormEvent) {
    event.preventDefault();
    const validation = validateSettings(settings) || validateSettings({ ...settings, difyBaseUrl: settings.evaluationDify?.baseUrl ?? '', model: writer });
    if (validation) { setError(validation); return; }
    saveSettings(settings); saveReportSettings({ ...state.reportSettings, writer });
    setError(''); notify('接入资料已保存。Dify 与报告模型仍需后续联调。', 'success');
  }
  return <><PageHeading title="接入设置" description="连接你的模型、Dify 和报告撰写模型。点击对应项目填写地址。" />
    <form className={s.settingsForm} onSubmit={saveConnections}><ConnectionCard icon={Bot} title="模型聊天" description="使用服务端预先设置好的模型，通过接入地址连接。" status={state.settings.model.baseUrl ? '已保存配置 · 未验证' : '尚未配置'}>
      <p className={x.connectionHint}>{state.settings.model.baseUrl || '尚未填写地址，可先体验聊天界面。'}</p><Link href="/?connect=1" className={`${s.button} ${s.secondary}`}>配置或测试模型连接<ArrowRight size={14} /></Link>
    </ConnectionCard><DifySettings purpose="dataset" /><DifySettings purpose="evaluation" /><WriterSettings writer={writer} onChange={setWriter} />
      {error && <p className={s.formError} role="alert">{error}</p>}<div className={s.settingsFooter}><span className={s.muted}>{dirty ? '有未保存的接入资料' : '所有连接均按需配置，不影响先使用聊天'}</span>
        <Button type="submit" disabled={!dirty}><Save size={15} />保存接入资料</Button></div></form>
  </>;
}
