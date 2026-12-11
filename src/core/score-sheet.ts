import { getReportThreshold, getResultScore, getSampleScore, isValidScore } from './evaluation.ts';
import { getSampleTags, normalizeSampleTags } from './sample-tags.ts';
import type { EvaluationReport, ScoredSample } from '../types/workbench.ts';

/** 前半为评测事实与裁判分（只读参考），后六列留给外部平台填写，导回时只读取这六列。 */
export const SCORE_SHEET_COLUMNS = ['样本ID', '题型', '问题', '参考答案', '模型回答', '裁判准确性', '裁判完整性', '裁判相关性',
  '当前综合得分', '是否通过', '当前标签', '评分说明', '人工准确性', '人工完整性', '人工相关性', '人工综合得分', '人工评语', '人工标签'] as const;
type ColumnName = typeof SCORE_SHEET_COLUMNS[number];
export type SheetCell = string | number | boolean | Date | null;

export interface ScoreSheetRow { cells: SheetCell[]; passed: boolean }

export function buildScoreSheetRows(report: EvaluationReport): ScoreSheetRow[] {
  const threshold = getReportThreshold(report);
  return report.results.map(sample => {
    const score = getResultScore(sample);
    return { passed: score >= threshold, cells: [sample.id, sample.category, sample.question, sample.referenceAnswer, sample.answer,
      sample.scores.accuracy, sample.scores.completeness, sample.scores.relevance, score, score >= threshold ? '通过' : '未通过',
      getSampleTags(sample).join('、'), sample.feedback, null, null, null, null, null, null] };
  });
}

function readNumber(value: SheetCell | undefined, label: string, row: number): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const score = typeof value === 'number' ? value : Number(String(value).trim());
  if (!isValidScore(score)) throw new Error(`第 ${row} 行「${label}」需要是 0–100 的数字。`);
  return score;
}

function readText(value: SheetCell | undefined): string {
  return value === null || value === undefined ? '' : String(value).trim();
}

function applyRow(sample: ScoredSample, read: (column: ColumnName) => SheetCell | undefined, row: number): ScoredSample {
  const dimensions = (['人工准确性', '人工完整性', '人工相关性'] as const).map(column => readNumber(read(column), column, row));
  const overall = readNumber(read('人工综合得分'), '人工综合得分', row);
  const filledDimensions = dimensions.filter(score => score !== undefined).length;
  if (filledDimensions > 0 && filledDimensions < dimensions.length) throw new Error(`第 ${row} 行人工维度分需要三项都填，或只填人工综合得分。`);
  const feedback = readText(read('人工评语'));
  const tags = readText(read('人工标签'));
  let result: ScoredSample = { ...sample };
  if (filledDimensions === dimensions.length) {
    const [accuracy, completeness, relevance] = dimensions as number[];
    result = { ...result, scores: { accuracy, completeness, relevance }, externalScore: undefined, scoreSource: 'external' };
  }
  if (overall !== undefined) {
    // 与三维平均一致时不单独记录，避免两处分数重复。
    result = { ...result, externalScore: overall === getSampleScore(result.scores) ? undefined : overall, scoreSource: 'external' };
  }
  if (feedback) result.feedback = feedback;
  if (tags) result.manualTags = normalizeSampleTags(tags.split(/[、,，;；]/));
  return result;
}

/** 把外部平台填写的人工列合并回报告样本；未填写的行保留原分数。返回更新后的样本和实际改动的行数。 */
export function applyExternalScores(report: EvaluationReport, sheet: SheetCell[][]): { results: ScoredSample[]; updatedCount: number } {
  const [header, ...rows] = sheet;
  const indexes = new Map((header ?? []).map((cell, index) => [readText(cell), index]));
  const missing = SCORE_SHEET_COLUMNS.filter(column => !indexes.has(column));
  if (missing.length) throw new Error(`评分表缺少列：${missing.join('、')}。请使用本报告导出的 Excel 模板。`);
  const byId = new Map(report.results.map(sample => [sample.id, sample]));
  const updates = new Map<string, ScoredSample>();
  rows.forEach((cells, offset) => {
    const read = (column: ColumnName) => cells[indexes.get(column) as number];
    const id = readText(read('样本ID'));
    if (!id) return;
    const sample = byId.get(id);
    if (!sample) throw new Error(`第 ${offset + 2} 行的样本ID不属于当前报告。`);
    const updated = applyRow(sample, read, offset + 2);
    if (JSON.stringify(updated) !== JSON.stringify(sample)) updates.set(id, updated);
  });
  return { results: report.results.map(sample => updates.get(sample.id) ?? sample), updatedCount: updates.size };
}
