import { buildDemoDataset } from './demo-fixtures.ts';
import type { Dataset, EvaluationSource } from '../types/workbench.ts';

export function createDemoEvaluationSet(options: {
  name: string; count: number; source: EvaluationSource; dataset?: Dataset;
}): Dataset {
  if (!options.name.trim() || !options.source.reference.trim() || !options.source.instructions.trim()) throw new Error('请填写评测集名称、来源及生成要求。');
  if (!Number.isInteger(options.count) || options.count < 1 || options.count > 1000) throw new Error('评测样本数需要是 1–1,000 的整数。');
  const result = buildDemoDataset({ config: { topic: options.name.trim(), requirements: options.source.instructions,
    sampleCount: options.count, trainRatio: 0 } });
  if (options.source.kind === 'rewrite') {
    if (!options.dataset || options.count > options.dataset.trainingSamples.length) throw new Error('改写数量不能超过来源数据集的训练样本数。');
    result.evaluationSamples = options.dataset.trainingSamples.slice(0, options.count).map((sample, index) => ({ ...sample,
      id: `${result.id}-${index + 1}`, question: `请换一个角度分析：${sample.question}`, category: `改写·${sample.category}` }));
  }
  return { ...result, evaluationSource: options.source };
}
