import type { DimensionScores, EvaluationReport, ReportMetrics, ScoredSample } from '../types/workbench.ts';

export const PASS_THRESHOLD = 80;
export const SCORE_MAX = 100;
export const DIMENSIONS = [
  { key: 'accuracy', label: '准确性', description: '回答与参考答案的一致程度', color: '#4263eb' },
  { key: 'completeness', label: '完整性', description: '关键知识点与必要步骤的覆盖程度', color: '#8b79e8' },
  { key: 'relevance', label: '相关性', description: '回答对问题及上下文的聚焦程度', color: '#25a791' },
] as const;

export function roundScore(score: number): number {
  return Math.round(score * 10) / 10;
}

export function isValidScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= SCORE_MAX;
}

export function validatePassThreshold(threshold: number): string | undefined {
  if (!isValidScore(threshold)) return `通过线需要是 0–${SCORE_MAX} 之间的分数。`;
}

export function getSampleScore(scores: DimensionScores): number {
  return roundScore((scores.accuracy + scores.completeness + scores.relevance) / DIMENSIONS.length);
}

/** 外部平台给出的综合分优先，否则取三维平均。 */
export function getResultScore(sample: ScoredSample): number {
  return sample.externalScore ?? getSampleScore(sample.scores);
}

export function getReportThreshold(report: Pick<EvaluationReport, 'passThreshold'>): number {
  return report.passThreshold ?? PASS_THRESHOLD;
}

export function summarizeResults(results: ScoredSample[], threshold = PASS_THRESHOLD): ReportMetrics {
  if (!results.length) throw new Error('评测结果为空，无法生成报告。');
  const average = (key: keyof DimensionScores) => roundScore(
    results.reduce((sum, result) => sum + result.scores[key], 0) / results.length);
  const passedCount = results.filter(result => getResultScore(result) >= threshold).length;
  return {
    accuracy: average('accuracy'), completeness: average('completeness'), relevance: average('relevance'),
    overall: roundScore(results.reduce((sum, result) => sum + getResultScore(result), 0) / results.length),
    passedCount, passRate: roundScore(passedCount / results.length * SCORE_MAX), sampleCount: results.length,
  };
}

export function getRecommendations(metrics: ReportMetrics): string[] {
  const weakest = [...DIMENSIONS].sort((left, right) => metrics[left.key] - metrics[right.key])[0];
  const remainingCount = metrics.sampleCount - metrics.passedCount;
  return [
    `优先提升${weakest.label}：复查对应低分样本，补充覆盖不足的训练案例与参考答案。`,
    remainingCount > 0
      ? `针对 ${remainingCount} 条待改进样本整理错误类型，增加边界条件和复杂情境的示例。`
      : '本次评测样本全部通过。建议扩大样本覆盖，增加边界条件和复杂情境，进一步检验模型表现。',
    '保持评测集独立，在火山方舟完成下一轮微调后，用同一评测集复测并比较结果。',
  ];
}
