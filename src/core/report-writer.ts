import { getResultScore } from './evaluation.ts';
import { summarizeSampleTags } from './sample-tags.ts';
import { isRecord } from '../utils/guards.ts';
import { parseJsonText } from '../utils/json-text.ts';
import type { WireMessage } from './chat.ts';
import type { ModelConnection, ReportMetrics, ReportSection, ScoredSample } from '../types/workbench.ts';

export const MAX_WEAK_SAMPLES = 20;
const MAX_EXCERPT_LENGTH = 300;
const MAX_RECOMMENDATIONS = 8;

export interface ReportFacts {
  topic: string;
  modelName: string;
  passThreshold: number;
  metrics: ReportMetrics;
  tags: { label: string; count: number; percentage: number }[];
  weakSamples: { question: string; score: number; feedback: string }[];
}
export interface WriterSection { id: string; title: string }
export interface WrittenReport { conclusion: string; recommendations: string[]; customContent: Record<string, string> }

function excerpt(text: string): string {
  return text.length > MAX_EXCERPT_LENGTH ? `${text.slice(0, MAX_EXCERPT_LENGTH)}…` : text;
}

/** 只把汇总事实和最低分样本交给报告模型，控制请求体大小。 */
export function buildReportFacts(options: { topic: string; model: ModelConnection; metrics: ReportMetrics; results: ScoredSample[]; passThreshold: number }): ReportFacts {
  const weakSamples = options.results.filter(result => getResultScore(result) < options.passThreshold)
    .sort((left, right) => getResultScore(left) - getResultScore(right)).slice(0, MAX_WEAK_SAMPLES)
    .map(result => ({ question: excerpt(result.question), score: getResultScore(result), feedback: excerpt(result.feedback) }));
  return { topic: options.topic, modelName: options.model.name, passThreshold: options.passThreshold,
    metrics: options.metrics, tags: summarizeSampleTags(options.results), weakSamples };
}

export function getCustomSections(sections: ReportSection[]): WriterSection[] {
  return sections.filter(section => section.enabled && section.kind === 'custom').map(({ id, title }) => ({ id, title }));
}

export function buildWriterMessages(options: { facts: ReportFacts; sections: WriterSection[] }): WireMessage[] {
  const sectionSpec = options.sections.length
    ? `,"sections":{${options.sections.map(section => `${JSON.stringify(section.id)}:${JSON.stringify(`「${section.title}」章节正文`)}`).join(',')}}` : '';
  return [
    { role: 'system', content: '你是模型评测报告撰写人。只依据给定的评测事实撰写，不编造数据；数字保留一位小数；语言简洁专业。'
      + '只返回一个 JSON 对象，不要代码围栏或其他文字：'
      + `{"conclusion":"评测结论，3–5 句","recommendations":["改进建议，3–5 条"]${sectionSpec}}` },
    { role: 'user', content: `评测事实（JSON）：\n${JSON.stringify(options.facts)}` },
  ];
}

export function parseWrittenReport(text: string, sections: WriterSection[]): WrittenReport {
  let parsed: unknown;
  try { parsed = parseJsonText(text); } catch { throw new Error('报告模型未返回有效 JSON。'); }
  if (!isRecord(parsed) || typeof parsed.conclusion !== 'string' || !parsed.conclusion.trim()) throw new Error('报告模型没有给出评测结论。');
  const recommendations = Array.isArray(parsed.recommendations)
    ? parsed.recommendations.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map(item => item.trim()).slice(0, MAX_RECOMMENDATIONS) : [];
  if (!recommendations.length) throw new Error('报告模型没有给出改进建议。');
  const written = isRecord(parsed.sections) ? parsed.sections : {};
  const customContent = Object.fromEntries(sections.map(section => [section.id, written[section.id]]));
  if (!Object.values(customContent).every(content => typeof content === 'string' && content.trim())) throw new Error('报告模型缺少自定义章节正文。');
  return { conclusion: parsed.conclusion.trim(), recommendations, customContent: customContent as Record<string, string> };
}
