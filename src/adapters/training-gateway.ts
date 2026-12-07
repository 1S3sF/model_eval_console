import { assertUniqueQuestions, assertEvaluationDisjoint, buildTrainingDataset, DIFY_CHUNK_SIZE, validateDifyTraining } from '../core/dify-training.ts';
import { isRecord } from '../utils/guards.ts';
import type { DatasetConfig, QuestionSample, WorkbenchGateway } from '../types/workbench.ts';

async function generateDataset(config: DatasetConfig) {
  const error = validateDifyTraining(config); if (error) throw new Error(error);
  const samples: QuestionSample[] = []; const messageIds: string[] = [];
  while (samples.length < config.sampleCount) {
    const response = await fetch('/api/training',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({config,offset:samples.length,count:Math.min(DIFY_CHUNK_SIZE,config.sampleCount-samples.length),excluded:samples.map(sample=>sample.question)})});
    const result: unknown = await response.json();
    if (!response.ok) throw new Error(isRecord(result)&&typeof result.error==='string'?result.error:'训练数据生成失败。');
    if (!isRecord(result)||!Array.isArray(result.samples)||!result.samples.length) throw new Error('训练数据接口返回格式无效。');
    samples.push(...result.samples as QuestionSample[]); assertUniqueQuestions(samples);
    if (typeof result.messageId==='string') messageIds.push(result.messageId);
  }
  return buildTrainingDataset({config,samples,messageIds});
}

export function createTrainingGateway(trainingQuestions:string[]=[]): WorkbenchGateway {
  const unavailable = async (): Promise<never> => {throw new Error('当前Dify仅接通训练数据生成，尚未接通真实评测和报告。');};
  return {async generateDataset(config){const dataset=await generateDataset(config);if(config.purpose==='evaluation')assertEvaluationDisjoint(dataset.evaluationSamples.map(sample=>sample.question),trainingQuestions);return dataset;},inferSamples:unavailable,scoreSamples:unavailable,writeReport:unavailable};
}
