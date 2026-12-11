import { DIMENSIONS, isValidScore } from './evaluation.ts';
import { DEFAULT_SAMPLE_TAGS, hasValidSampleTags, MAX_SAMPLE_TAGS, MAX_TAG_LENGTH } from './sample-tags.ts';
import { isRecord } from '../utils/guards.ts';
import { parseJsonText } from '../utils/json-text.ts';
import type { WireMessage } from './chat.ts';
import type { DimensionScores, ScoredSample } from '../types/workbench.ts';

export interface JudgeInput { question: string; referenceAnswer: string; answer: string }
export type JudgeVerdict = Pick<ScoredSample, 'scores' | 'feedback' | 'autoTags'>;

const DIMENSION_GUIDE = DIMENSIONS.map(dimension => `${dimension.key}（${dimension.label}）：${dimension.description}`).join('；');

export function buildJudgeMessages(input: JudgeInput): WireMessage[] {
  return [
    { role: 'system', content: '你是严格、客观的模型评测裁判。依据参考答案评价待测模型的回答，不因语气或篇幅加分。'
      + `按三个维度分别给出 0–100 的分数：${DIMENSION_GUIDE}。`
      + `给出 1–3 个标签说明主要问题或亮点，优先使用：${DEFAULT_SAMPLE_TAGS.join('、')}；每个标签不超过 ${MAX_TAG_LENGTH} 字，并附一句理由。`
      + '只返回一个 JSON 对象，不要代码围栏或其他文字：'
      + '{"accuracy":数字,"completeness":数字,"relevance":数字,"feedback":"一两句评分说明","tags":[{"label":"标签","reason":"理由"}]}' },
    { role: 'user', content: `【问题】\n${input.question}\n\n【参考答案】\n${input.referenceAnswer}\n\n【待测模型回答】\n${input.answer}` },
  ];
}

export function parseJudgeVerdict(text: string): JudgeVerdict {
  let parsed: unknown;
  try { parsed = parseJsonText(text); } catch { throw new Error('裁判模型未返回有效 JSON 评分。'); }
  if (!isRecord(parsed)) throw new Error('裁判模型评分格式无效。');
  const scores = Object.fromEntries(DIMENSIONS.map(dimension => [dimension.key, parsed[dimension.key]]));
  if (!Object.values(scores).every(isValidScore)) throw new Error('裁判模型返回的维度分数需要是 0–100 的数字。');
  if (typeof parsed.feedback !== 'string' || !parsed.feedback.trim()) throw new Error('裁判模型没有给出评分说明。');
  const autoTags = Array.isArray(parsed.tags) ? parsed.tags.slice(0, MAX_SAMPLE_TAGS).filter(isRecord)
    .map(tag => ({ label: String(tag.label ?? '').trim(), reason: String(tag.reason ?? '').trim() })) : [];
  if (!hasValidSampleTags({ autoTags })) throw new Error('裁判模型返回的标签格式无效。');
  return { scores: scores as unknown as DimensionScores, feedback: parsed.feedback.trim(), autoTags };
}
