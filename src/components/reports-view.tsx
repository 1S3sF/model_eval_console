'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, CheckCircle2, ClipboardCheck, Download, Eye, FileText, Info, Link2, Search, Settings2, Sparkles, Target } from 'lucide-react';
import { PASS_THRESHOLD } from '@/core/evaluation';
import type { EvaluationReport } from '@/types/workbench';
import { formatDate, formatFullDate } from '@/utils/format';
import { DimensionBars } from './dimension-bars';
import { SampleTable } from './sample-table';
import { SampleTagReview } from './sample-tag-review';
import { ReportDashboard } from './report-dashboard';
import { DemoBadge, EmptyState, PageHeading } from './ui';
import { useWorkspace } from './workspace-provider';
import { getReportSections, getSectionMarkdown, serializeReportMarkdown } from '@/core/report-document';
import { downloadText } from '@/adapters/download-text';
import { FeishuWindow, ReportSettingsModal } from './report-settings-modal';
import { Button } from './ui';
import x from './extensions.module.css';
import s from './workspace.module.css';

function ScoreRing({ score }: { score: number }) {
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  return <div className={s.scoreRing}><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r={radius} fill="none" stroke="#edf0f9" strokeWidth="7" />
    <circle cx="60" cy="60" r={radius} fill="none" stroke="#4263eb" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${circumference * score / 100} ${circumference}`}
      transform="rotate(-90 60 60)" /></svg><div><strong>{score.toFixed(1)}</strong><span>综合得分 / 100</span></div></div>;
}

function ReportHeader({ report }: { report: EvaluationReport }) {
  return <div className={s.reportDocumentHeader}><div className={s.reportEyebrow}><span><FileText size={14} />EVALUATION REPORT</span><DemoBadge /></div>
    <h2>{report.topic}<br /><span>模型评测报告</span></h2><p>只读浏览稿 · {report.document ? `编写模型配置：${report.document.writer.name}（演示编写）` : '默认报告模板'}。</p>
  </div>;
}

function ReportSummary({ report }: { report: EvaluationReport }) {
  return <>
    <div className={s.reportScoreGrid}><ScoreRing score={report.metrics.overall} /><div className={s.reportScoreDetails}><DimensionBars report={report} /></div></div>
    <div className={s.reportKeyStats}><div><span>评测样本</span><strong>{report.metrics.sampleCount}<small> 条</small></strong></div>
      <div><span>通过样本</span><strong>{report.metrics.passedCount}<small> 条</small></strong></div><div><span>通过率</span><strong>{report.metrics.passRate.toFixed(1)}<small> %</small></strong></div>
      <div><span>待改进样本</span><strong>{report.metrics.sampleCount - report.metrics.passedCount}<small> 条</small></strong></div></div>
    <div className={s.reportConclusion}><ClipboardCheck size={18} /><div><h4>评测结论</h4><p>{report.conclusion}</p></div></div>
  </>;
}

function ReportRecommendations({ report }: { report: EvaluationReport }) {
  return <>
    <div className={s.recommendations}>{report.recommendations.map((recommendation, index) => <div key={recommendation}>
      <span>{String(index + 1).padStart(2, '0')}</span><p>{recommendation}</p></div>)}</div>
    <div className={s.scoringMethod}><Info size={14} /><p>评分方法：准确性、完整性、相关性等权平均，单维度满分 100；综合得分 ≥ {PASS_THRESHOLD} 分为通过。当前评分来自固定演示规则。</p></div>
  </>;
}

function ReportDocument({ report }: { report: EvaluationReport }) {
  return <article className={`${s.panel} ${s.reportDocument}`}><ReportHeader report={report} />
    {getReportSections(report).map((section, index) => <section key={section.id} className={`${s.reportSection} ${section.kind === 'samples' ? s.reportSamples : ''}`}>
      <div className={s.reportSectionTitle}><span>{String(index + 1).padStart(2, '0')}</span><h3>{section.title}</h3></div>
      {section.kind === 'information' && <div className={s.reportMetadata}><div><span>待评测模型</span><strong>{report.model.name}</strong></div><div><span>评测时间</span><strong>{formatFullDate(report.createdAt)}</strong></div>
        <div><span>评测集与来源</span><strong>{report.topic} · {report.evaluationSource?.reference ?? '独立留出'}</strong></div><div><span>报告编号</span><strong>RPT-{report.id.slice(0, 8).toUpperCase()}</strong></div></div>}
      {section.kind === 'summary' && <ReportSummary report={report} />}
      {section.kind === 'recommendations' && <ReportRecommendations report={report} />}
      {section.kind === 'samples' && <SampleTable key={report.id} samples={report.results} scored />}
      {section.kind === 'custom' && <p className={x.customSection}>{getSectionMarkdown(report, section)}</p>}
    </section>)}
    <details className={s.reportSection}><summary>查看或修改样本标签</summary><SampleTagReview key={report.id} report={report} /></details>
    <footer className={s.reportDocumentFooter}><span><CheckCircle2 size={14} />评测结果可追溯</span><span>序衡 EvalStudio · 演示报告</span></footer></article>;
}

function ReportToolbar({ report }: { report: EvaluationReport }) {
  const { state, replaceReport, notify } = useWorkspace();
  const [modal, setModal] = useState<'structure' | 'feishu' | null>(null);
  const [writing, setWriting] = useState(false);
  async function writeDocument() {
    if (writing) return;
    setWriting(true);
    const snapshot = structuredClone(state.reportSettings);
    await new Promise<void>(resolve => setTimeout(resolve, 750));
    replaceReport({ ...report, document: { sections: snapshot.sections, writer: snapshot.writer,
      generatedAt: new Date().toISOString(), mode: 'demo' } });
    setWriting(false); notify('已按配置结构生成只读浏览稿。当前为演示编写。', 'success');
  }
  return <><div className={`${s.panel} ${x.reportToolbar}`}><span><Eye size={15} />报告浏览窗口 <small>无正文编辑模式</small></span><div>
    <Button variant="secondary" disabled={writing} onClick={() => setModal('structure')}><Settings2 size={14} />自定义报告内容</Button>
    <Button disabled={writing} onClick={() => void writeDocument()}><Sparkles size={14} />{writing ? '正在编写…' : '按配置生成报告'}</Button>
    <Button variant="secondary" disabled={writing} onClick={() => setModal('feishu')}><Link2 size={14} />飞书接入（预留）</Button>
    <Button variant="secondary" disabled={writing} onClick={() => downloadText({ content: serializeReportMarkdown(report), filename: `${report.topic}_评测报告.md`, contentType: 'text/markdown;charset=utf-8' })}><Download size={14} />导出 MD</Button>
    </div></div>
    {modal === 'structure' && <ReportSettingsModal onClose={() => setModal(null)} />}{modal === 'feishu' && <FeishuWindow onClose={() => setModal(null)} />}</>;
}

export function ReportsView({ reportId }: { reportId?: string }) {
  const { state } = useWorkspace();
  const router = useRouter();
  const [selectedId, setSelectedId] = useState('');
  const [view, setView] = useState<'dashboard' | 'document'>(reportId ? 'document' : 'dashboard');
  const report = state.reports.find(item => item.id === (reportId ?? selectedId)) ?? (!reportId ? state.reports[0] : undefined);
  return <><PageHeading title="评测报告" description="先看数据表现，再浏览报告；支持自定义章节、导出 MD 和飞书接入。" />
    <label className={s.field}>选择评测报告<select aria-label="选择评测报告" value={report?.id ?? ''} onChange={event=>{setSelectedId(event.target.value);if(reportId)router.push(`/reports/${event.target.value}`);}}>{state.reports.map(item=><option key={item.id} value={item.id}>{item.topic} · {formatDate(item.createdAt)}</option>)}</select></label>
    <div className={x.segmented} style={{margin:'24px 0'}}><button aria-pressed={view==='dashboard'} onClick={()=>setView('dashboard')}>数据看板</button><button aria-pressed={view==='document'} onClick={()=>setView('document')}>报告浏览</button></div>
    {report && <ReportToolbar report={report} />}
    {!state.reports.length ? <EmptyState title="你的第一份报告，即将开始" description="完成一次模型评测，即可在这里查看完整报告。" icon={FileText}
      action={<Link href="/evaluations" className={`${s.button} ${s.primary}`}>前往评测中心<ArrowRight size={15} /></Link>} />
      : <div>
        {report ? view==='dashboard'?<ReportDashboard report={report} />:<ReportDocument report={report} /> : <div className={s.panel}><EmptyState title="未找到这份报告" description="请在上方选择当前工作空间中的报告。" icon={FileText} /></div>}</div>}
  </>;
}
