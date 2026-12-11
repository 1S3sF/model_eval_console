import type { EvaluationReport, ReportSection, ReportSettings } from '../types/workbench.ts';
import { getReportThreshold, getResultScore } from './evaluation.ts';
import { serializeSampleTags, serializeTagSummary } from './sample-tags.ts';

export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  sections: [
    { id: 'information', title: '评测信息', kind: 'information', enabled: true },
    { id: 'summary', title: '评测报告', kind: 'summary', enabled: true },
    { id: 'recommendations', title: '问题分析与改进建议', kind: 'recommendations', enabled: true },
    { id: 'samples', title: '样本评测明细', kind: 'samples', enabled: true },
  ],
  writer: { name: '报告编写模型', baseUrl: '', modelId: '' }, feishuTarget: '',
};

export function validateReportSettings(settings: ReportSettings): string | undefined {
  if (!settings.sections.some(section => section.enabled)) return '请至少启用一个报告章节。';
  if (settings.sections.some(section => !section.title.trim())) return '章节标题不能为空。';
  if (settings.sections.length > 12) return '最多支持 12 个报告章节。';
}

export function getReportSections(report: EvaluationReport): ReportSection[] {
  return (report.document?.sections ?? DEFAULT_REPORT_SETTINGS.sections).filter(section => section.enabled);
}

export function getSectionMarkdown(report: EvaluationReport, section: ReportSection): string {
  if (section.kind === 'information') return `- 模型：${report.model.name}\n- 评测集：${report.topic}\n- 时间：${report.createdAt}\n- 报告 ID：${report.id}\n- 数据属性：${report.isDemo ? '演示数据' : '真实评测'}\n- 通过线：综合得分 ≥ ${getReportThreshold(report)}\n- 评测来源：${report.evaluationSource?.reference ?? '独立留出评测集'}`;
  if (section.kind === 'summary') return `| 指标 | 结果 |\n| --- | ---: |\n| 综合得分 | ${report.metrics.overall.toFixed(1)} |\n| 准确性 | ${report.metrics.accuracy.toFixed(1)} |\n| 完整性 | ${report.metrics.completeness.toFixed(1)} |\n| 相关性 | ${report.metrics.relevance.toFixed(1)} |\n| 样本数 | ${report.metrics.sampleCount} |\n| 通过率 | ${report.metrics.passRate.toFixed(1)}% |\n\n${report.conclusion}`;
  if (section.kind === 'recommendations') return report.recommendations.map((item, index) => `${index + 1}. ${item}`).join('\n');
  if (section.kind === 'samples') return report.results.map((sample, index) => `### 样本 ${index + 1}\n\n**问题：** ${sample.question}\n\n**参考答案：** ${sample.referenceAnswer}\n\n**模型回答：** ${sample.answer}\n\n**综合得分：** ${getResultScore(sample)}${getResultScore(sample) < getReportThreshold(report) ? '（未通过）' : ''}\n\n**评分说明：** ${sample.feedback}\n\n${serializeSampleTags(sample)}`).join('\n\n');
  return report.document?.customContent?.[section.id]
    ?? `「${section.title}」为自定义章节，尚未由报告模型撰写。配置报告撰写模型后，点击「按配置生成报告」生成正文。`;
}

export function serializeReportMarkdown(report: EvaluationReport): string {
  const sections = getReportSections(report).map((section, index) => `## ${index + 1}. ${section.title}\n\n${getSectionMarkdown(report, section)}`);
  return `# ${report.topic} · 模型评测报告${report.isDemo ? '\n\n> 演示评测报告，不代表真实模型能力。' : ''}\n\n${sections.join('\n\n')}\n\n## 样本标签统计\n\n${serializeTagSummary(report.results)}\n\n## 标签复核明细\n\n${report.results.map(sample => `### ${sample.id}\n\n**问题：** ${sample.question}\n\n${serializeSampleTags(sample)}`).join('\n\n')}\n`;
}
