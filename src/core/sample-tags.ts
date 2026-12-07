import type { ScoredSample } from '../types/workbench.ts';
import { isRecord } from '../utils/guards.ts';

export const DEFAULT_SAMPLE_TAGS = ['事实错误', '回答不完整', '偏离问题', '表现优秀'];
export const MAX_SAMPLE_TAGS = 20;
export const MAX_TAG_LENGTH = 30;

function isTagLabel(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_TAG_LENGTH;
}

export function hasValidSampleTags(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (value.autoTags === undefined || (Array.isArray(value.autoTags) && value.autoTags.length <= MAX_SAMPLE_TAGS
    && value.autoTags.every(tag => isRecord(tag) && isTagLabel(tag.label) && typeof tag.reason === 'string' && tag.reason.trim().length > 0)))
    && (value.manualTags === undefined || (Array.isArray(value.manualTags) && value.manualTags.length <= MAX_SAMPLE_TAGS && value.manualTags.every(isTagLabel)));
}

export function normalizeSampleTags(labels: string[]): string[] {
  const tags = [...new Set(labels.map(label => label.trim()).filter(Boolean))];
  if (tags.length > MAX_SAMPLE_TAGS || tags.some(tag => tag.length > MAX_TAG_LENGTH)) {
    throw new Error(`每条样本最多 ${MAX_SAMPLE_TAGS} 个标签，每个标签最多 ${MAX_TAG_LENGTH} 字。`);
  }
  return tags;
}

export function getSampleTags(sample: ScoredSample): string[] {
  return sample.manualTags ?? [...new Set((sample.autoTags ?? []).map(tag => tag.label))];
}

export function summarizeSampleTags(samples: ScoredSample[]) {
  const counts = new Map<string, number>();
  for (const sample of samples) for (const tag of new Set(getSampleTags(sample))) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count, percentage: samples.length ? Math.round(count / samples.length * 1000) / 10 : 0 }));
}

export function serializeSampleTags(sample: ScoredSample): string {
  const tags = getSampleTags(sample);
  const reasons = (sample.autoTags ?? []).map(tag => `- ${tag.label}：${tag.reason}`).join('\n');
  return `**标签（${sample.manualTags === undefined ? '自动' : '人工复核'}）：** ${tags.join('、') || '无'}${reasons ? `\n\n**自动标签依据：**\n${reasons}` : ''}`;
}

export function serializeTagSummary(samples: ScoredSample[]): string {
  return summarizeSampleTags(samples).map(tag => `- ${tag.label}：${tag.count} 条（${tag.percentage}%）`).join('\n') || '暂无标签。';
}
