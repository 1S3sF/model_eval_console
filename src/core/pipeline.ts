import { validateDifyTraining } from './dify-training.ts';
import { validatePassThreshold } from './evaluation.ts';
import type { DifyFormConfig } from '../types/dify.ts';
import type { DatasetConfig, ModelConnection, RunRequest } from '../types/workbench.ts';

export const PIPELINE_RATIOS = [0.8, 0.7, 0.9] as const;

export interface PipelineDraft {
  topic: string;
  requirements: string;
  total: number;
  trainRatio: number;
  passThreshold: number;
  training: DifyFormConfig;
  evaluation: DifyFormConfig;
}

/** 按比例拆分总数：训练集四舍五入，其余归评测集。 */
export function splitPipelineCount(total: number, trainRatio: number): { training: number; evaluation: number } {
  const training = Math.round(total * trainRatio);
  return { training, evaluation: total - training };
}

/** 生成真实全流程请求；任一配置无效时抛出带原因的错误。 */
export function buildPipelineRequest(draft: PipelineDraft, model: ModelConnection): RunRequest {
  if (!Number.isInteger(draft.total) || draft.total < 1) throw new Error('总样本数需要是正整数。');
  const counts = splitPipelineCount(draft.total, draft.trainRatio);
  const shared = { topic: draft.topic.trim(), requirements: draft.requirements.trim() };
  const config: DatasetConfig = { ...shared, sampleCount: counts.training, trainRatio: 1, dify: draft.training };
  const evaluationConfig: DatasetConfig = { ...shared, sampleCount: counts.evaluation, trainRatio: 0, purpose: 'evaluation', dify: draft.evaluation };
  const error = prefix('训练集', validateDifyTraining(config)) ?? prefix('评测集', validateDifyTraining(evaluationConfig))
    ?? validatePassThreshold(draft.passThreshold);
  if (error) throw new Error(error);
  return { kind: 'pipeline', source: 'dify', config, evaluationConfig, model, passThreshold: draft.passThreshold };
}

function prefix(label: string, message: string | undefined): string | undefined {
  return message && `${label}：${message}`;
}
