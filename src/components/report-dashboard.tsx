'use client';
import type { EvaluationReport } from '@/types/workbench';
import { DimensionBars } from './dimension-bars';
import { summarizeSampleTags } from '@/core/sample-tags';
import { getReportThreshold } from '@/core/evaluation';
import s from './report-dashboard.module.css';

export function ReportDashboard({ report }: { report: EvaluationReport }) {
  const { metrics } = report;
  const tags = summarizeSampleTags(report.results);
  const cards = [
    ['综合得分', metrics.overall.toFixed(1), '满分 100'],
    ['通过率', `${metrics.passRate.toFixed(1)}%`, `${metrics.passedCount} 条通过`],
    ['评测样本', String(metrics.sampleCount), '条独立评测样本'],
    ['待改进', String(metrics.sampleCount - metrics.passedCount), '条样本需关注'],
  ];
  return <section aria-label="评测数据看板" className={s.dashboard}><div className={s.heading}><div><h2>{report.topic}</h2><p>{report.model.name} · 当前报告的数据看板</p></div><span>{report.isDemo ? '演示数据' : '真实评测'}</span></div>
    <div className={s.cards}>{cards.map(([title,value,note])=><section key={title}><h3>{title}</h3><strong>{value}</strong><p>{note}</p></section>)}</div>
    <div className={s.charts}><section><h3>各项能力评分</h3><DimensionBars report={report} /></section><section><h3>通过情况</h3><div className={s.track} role="img" aria-label={`通过 ${metrics.passedCount} 条，待改进 ${metrics.sampleCount-metrics.passedCount} 条`}><span style={{width:`${metrics.passRate}%`}} /></div><p>通过：{metrics.passedCount} 条</p><p>待改进：{metrics.sampleCount-metrics.passedCount} 条</p><p>通过标准：综合得分 ≥ {getReportThreshold(report)} 分</p></section></div>
    <section className={s.conclusion}><h3>评测结论</h3><p>{report.conclusion}</p></section>
    <section className={s.conclusion}><h3>样本标签分布</h3>{tags.length?<div className={s.tags}>{tags.map(tag=><span key={tag.label}>{tag.label} · {tag.count} 条（{tag.percentage}%）</span>)}</div>:<p>暂无标签，可在报告中的「样本标签复核」补充。</p>}<p>比例按全部样本计算；一条样本可有多个标签。</p></section>
  </section>;
}
