'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUp, Plus, X } from 'lucide-react';
import { validateReportSettings } from '@/core/report-document';
import type { ReportSection, ReportSettings } from '@/types/workbench';
import { Button, Modal } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';
import x from './extensions.module.css';

function SectionRows({ sections, onChange }: { sections: ReportSection[]; onChange: (sections: ReportSection[]) => void }) {
  function moveSection(index: number, direction: number) {
    const result = [...sections]; const target = index + direction;
    [result[index], result[target]] = [result[target], result[index]]; onChange(result);
  }
  return <div className={x.sectionRows}>{sections.map((section, index) => <div key={section.id}>
    <input aria-label={`启用章节 ${index + 1}`} type="checkbox" checked={section.enabled} onChange={event => onChange(sections.map(item => item.id === section.id ? { ...item, enabled: event.target.checked } : item))} />
    <span>{String(index + 1).padStart(2, '0')}</span><input aria-label={`章节 ${index + 1} 标题`} value={section.title} maxLength={80} onChange={event => onChange(sections.map(item => item.id === section.id ? { ...item, title: event.target.value } : item))} />
    <button type="button" className={s.iconButton} aria-label={`上移章节 ${index + 1}`} disabled={index === 0} onClick={() => moveSection(index, -1)}><ArrowUp size={14} /></button>
    <button type="button" className={s.iconButton} aria-label={`下移章节 ${index + 1}`} disabled={index === sections.length - 1} onClick={() => moveSection(index, 1)}><ArrowDown size={14} /></button>
    {section.kind === 'custom' && <button type="button" className={s.iconButton} aria-label={`删除章节 ${index + 1}`} onClick={() => onChange(sections.filter(item => item.id !== section.id))}><X size={14} /></button>}
  </div>)}</div>;
}

export function ReportSettingsModal({ onClose }: { onClose: () => void }) {
  const { state, saveReportSettings, notify } = useWorkspace();
  const [settings, setSettings] = useState<ReportSettings>(structuredClone(state.reportSettings));
  const [error, setError] = useState('');
  function saveTemplate(event: FormEvent) {
    event.preventDefault();
    const validation = validateReportSettings(settings);
    if (validation) { setError(validation); return; }
    saveReportSettings(settings); notify('报告模板已保存。点击编写报告，将按新结构生成浏览稿。', 'success'); onClose();
  }
  return <Modal title="报告结构" subtitle="配置章节标题、顺序与显示项；生成后仅浏览，不编辑正文。" onClose={onClose} wide><form onSubmit={saveTemplate}>
    <SectionRows sections={settings.sections} onChange={sections => setSettings({ ...settings, sections })} />
    <Button type="button" variant="secondary" disabled={settings.sections.length >= 12} onClick={() => setSettings({ ...settings, sections: [...settings.sections,
      { id: crypto.randomUUID(), title: '自定义章节', kind: 'custom', enabled: true }] })}><Plus size={14} />添加章节</Button>
    <div className={x.writerBox}><h3>报告撰写模型</h3><p>撰写模型在接入设置中单独配置，密钥保存在本机服务端。真实评测报告会用它撰写结论、建议和自定义章节；演示报告不调用模型。</p>
      <Link href="/settings" className={s.textLink}>前往接入设置<ArrowRight size={13} /></Link></div>
    {error && <p role="alert" className={s.formError}>{error}</p>}<footer className={s.modalFooter}><span className={s.muted}>模板用于新报告与重新编写，不改动历史浏览稿</span><Button type="submit">保存报告配置</Button></footer>
  </form></Modal>;
}

export function FeishuWindow({ onClose }: { onClose: () => void }) {
  const { state, saveReportSettings, notify } = useWorkspace();
  const [target, setTarget] = useState(state.reportSettings.feishuTarget);
  return <Modal title="飞书文档接入" subtitle="预留报告发布目标，当前不会向飞书写入文档。" onClose={onClose}>
    <label className={s.field}>目标文档 / 文件夹链接<input name="feishuTarget" value={target} placeholder="粘贴后续用于接收报告的飞书链接" onChange={event => setTarget(event.target.value)} /></label>
    <div className={s.infoBox}>连接状态：尚未接入。当前可以下载 Markdown；后续通过飞书授权与字段映射，将浏览稿发布为文档。</div>
    <footer className={s.modalFooter}><span className={s.muted}>不会发送或发布任何内容</span><Button onClick={() => { saveReportSettings({ ...state.reportSettings, feishuTarget: target.trim() }); notify('飞书目标已保存，尚未连接发布。'); onClose(); }}>保存接入目标</Button></footer>
  </Modal>;
}
