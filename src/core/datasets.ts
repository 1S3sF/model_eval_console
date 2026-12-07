import type { Dataset, DatasetConfig, QuestionSample, SampleSplit } from '../types/workbench.ts';

export const DEFAULT_DATASET_CONFIG: DatasetConfig = {
  topic: '通用知识问答',
  requirements: '覆盖基础知识、实际应用和复杂场景。回答准确、清晰，包含必要的解释与示例。',
  sampleCount: 100,
  trainRatio: 0.8,
};
export const MIN_SAMPLE_COUNT = 10;
export const MAX_SAMPLE_COUNT = 1000;
const SHUFFLE_MULTIPLIER = 1664525;
const SHUFFLE_INCREMENT = 1013904223;

function selectHoldoutIndices(sampleCount: number, evaluationCount: number): Set<number> {
  const indices = Array.from({ length: sampleCount }, (_, index) => index);
  let seed = sampleCount;
  for (let index = indices.length - 1; index > 0; index--) {
    seed = (seed * SHUFFLE_MULTIPLIER + SHUFFLE_INCREMENT) >>> 0;
    const swapIndex = seed % (index + 1);
    [indices[index], indices[swapIndex]] = [indices[swapIndex], indices[index]];
  }
  return new Set(indices.slice(0, evaluationCount));
}

export function validateDatasetConfig(config: DatasetConfig): string | undefined {
  if (!config.topic.trim()) return '请填写数据集主题。';
  if (config.topic.trim().length > 60) return '主题最多填写 60 个字符。';
  if (!config.requirements.trim()) return '请填写生成要求。';
  const minimum = config.trainRatio === 0 ? 1 : MIN_SAMPLE_COUNT;
  if (!Number.isInteger(config.sampleCount) || config.sampleCount < minimum
    || config.sampleCount > MAX_SAMPLE_COUNT) return `样本数量需要是 ${minimum}–1,000 之间的整数。`;
  if (!Number.isFinite(config.trainRatio) || (config.trainRatio !== 0 && config.trainRatio !== 1 && (config.trainRatio < 0.5 || config.trainRatio > 0.9))) {
    return '训练集占比需要在 50%–90% 之间。';
  }
}

export function splitSamples(samples: QuestionSample[], trainRatio: number) {
  const trainingCount = Math.round(samples.length * trainRatio);
  // 固定种子洗牌让划分可复现，并避免周期性采样只选中固定题型。
  const evaluationIndices = selectHoldoutIndices(samples.length, samples.length - trainingCount);
  return {
    trainingSamples: samples.filter((_, index) => !evaluationIndices.has(index)),
    evaluationSamples: samples.filter((_, index) => evaluationIndices.has(index)),
  };
}

export function serializeDataset(dataset: Dataset, split: SampleSplit): string {
  const samples = split === 'train' ? dataset.trainingSamples : dataset.evaluationSamples;
  return samples.map(sample => JSON.stringify(split === 'train' && !dataset.isDemo
    ? { messages: [{ role:'user',content:sample.question },{role:'assistant',content:sample.referenceAnswer}] }
    : split === 'train'
    ? { id: sample.id, messages: [
      { role: 'user', content: sample.question },
      { role: 'assistant', content: sample.referenceAnswer },
    ], is_demo: dataset.isDemo }
    : { id: sample.id, question: sample.question, reference_answer: sample.referenceAnswer,
      category: sample.category, is_demo: dataset.isDemo })).join('\n') + '\n';
}
