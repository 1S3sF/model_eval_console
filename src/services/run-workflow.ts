import { validateDatasetConfig } from '../core/datasets.ts';
import type { Dataset, ModelConnection, ReportSettings, RunRequest, WorkbenchGateway, WorkflowEvent } from '../types/workbench.ts';
import { PASS_THRESHOLD, validatePassThreshold } from '../core/evaluation.ts';
import { DEFAULT_REPORT_SETTINGS } from '../core/report-document.ts';
import { hasValidSampleTags } from '../core/sample-tags.ts';
import { assertEvaluationDisjoint, validateDifyTraining } from '../core/dify-training.ts';

interface EvaluationOptions {
  gateway: WorkbenchGateway;
  runId: string;
  dataset: Dataset;
  model: ModelConnection;
  onEvent: (event: WorkflowEvent) => void;
  reportSettings?: ReportSettings;
  passThreshold?: number;
}

async function evaluateDataset(options: EvaluationOptions): Promise<void> {
  const { gateway, dataset, model, onEvent } = options;
  if (!dataset.evaluationSamples.length) throw new Error('所选数据集没有可用的评测样本。');
  if (!model.name.trim()) throw new Error('请先填写模型名称。');
  const passThreshold = options.passThreshold ?? PASS_THRESHOLD;
  const thresholdError = validatePassThreshold(passThreshold); if (thresholdError) throw new Error(thresholdError);
  onEvent({ type: 'stage', stage: 'infer', total: dataset.evaluationSamples.length });
  const predictions = await gateway.inferSamples({ dataset, model,
    onProgress: completed => onEvent({ type: 'progress', completed }) });
  onEvent({ type: 'stage', stage: 'score', total: dataset.evaluationSamples.length });
  const results = await gateway.scoreSamples({ dataset, predictions,
    onProgress: completed => onEvent({ type: 'progress', completed }) });
  if (results.some(result => !hasValidSampleTags(result) || result.manualTags !== undefined)) throw new Error('评分接口标签格式无效；自动评分仅可返回 autoTags，不能覆盖人工标签。');
  if (results.length !== dataset.evaluationSamples.length
    || new Set(results.map(result => result.id)).size !== dataset.evaluationSamples.length
    || results.some(result => !dataset.evaluationSamples.some(sample => sample.id === result.id))) {
    throw new Error('评分结果与评测集不一致，已停止报告生成。');
  }
  onEvent({ type: 'stage', stage: 'report', total: 1 });
  const report = await gateway.writeReport({ runId: options.runId, dataset, model, results, passThreshold,
    settings: options.reportSettings ?? DEFAULT_REPORT_SETTINGS });
  onEvent({ type: 'report', report });
  onEvent({ type: 'progress', completed: 1 });
}

export async function executeWorkflow(options: {
  gateway: WorkbenchGateway; runId: string; request: RunRequest; onEvent: (event: WorkflowEvent) => void; reportSettings?: ReportSettings;
}): Promise<void> {
  const { request, gateway, onEvent } = options;
  if (request.kind === 'batch') {
    await generateBatch(options);
    return;
  }
  if (request.kind === 'pipeline' && 'source' in request) {
    await runLivePipeline({ ...options, request });
    return;
  }
  if (request.kind === 'evaluate') {
    await evaluateDataset({ ...options, dataset: request.dataset, model: request.model, passThreshold: request.passThreshold });
    return;
  }
  const error = validateDatasetConfig(request.config);
  if (error) throw new Error(error);
  onEvent({ type: 'stage', stage: 'generate', total: 1 });
  const dataset = await gateway.generateDataset(request.config);
  onEvent({ type: 'dataset', dataset: { ...dataset, generation: { mode: 'single' } } });
  onEvent({ type: 'progress', completed: 1 });
  if (request.kind === 'pipeline') {
    await evaluateDataset({ ...options, dataset, model: request.model });
  }
}

type LivePipelineRequest = Extract<RunRequest, { kind: 'pipeline'; source: 'dify' }>;

/** 真实全流程：训练 Dify → 评测 Dify → 与本次训练题去重 → 推理、评分、报告。 */
async function runLivePipeline(options: {
  gateway: WorkbenchGateway; runId: string; request: LivePipelineRequest; onEvent: (event: WorkflowEvent) => void; reportSettings?: ReportSettings;
}): Promise<void> {
  const { request, gateway, onEvent } = options;
  const error = validateDifyTraining(request.config) ?? validateDifyTraining(request.evaluationConfig);
  if (error) throw new Error(error);
  onEvent({ type: 'stage', stage: 'generate', total: 2 });
  const training = await gateway.generateDataset(request.config);
  onEvent({ type: 'dataset', dataset: { ...training, generation: { mode: 'single' } } });
  onEvent({ type: 'progress', completed: 1 });
  const evaluation = await gateway.generateDataset(request.evaluationConfig);
  assertEvaluationDisjoint(evaluation.evaluationSamples.map(sample => sample.question), training.trainingSamples.map(sample => sample.question));
  onEvent({ type: 'dataset', dataset: { ...evaluation, generation: { mode: 'single' } } });
  onEvent({ type: 'progress', completed: 2 });
  await evaluateDataset({ ...options, dataset: evaluation, model: request.model, passThreshold: request.passThreshold });
}

async function generateBatch(options: {
  gateway: WorkbenchGateway; runId: string; request: RunRequest; onEvent: (event: WorkflowEvent) => void;
}): Promise<void> {
  const { request, gateway, onEvent } = options;
  if (request.kind !== 'batch') throw new Error('批量任务类型不匹配。');
  if (!request.configs.length || request.configs.length > 50) throw new Error('每批需要 1–50 组生成配置。');
  for (const [index, config] of request.configs.entries()) {
    const error = request.source === 'dify' ? validateDifyTraining(config) : validateDatasetConfig(config);
    if (error) throw new Error(`第 ${index + 1} 行：${error}`);
  }
  onEvent({ type: 'stage', stage: 'generate', total: request.configs.length });
  for (const [index, config] of request.configs.entries()) {
    const dataset = await gateway.generateDataset(config);
    onEvent({ type: 'dataset', dataset: { ...dataset,
      generation: { mode: 'batch', batchId: options.runId, filename: request.filename, row: index + 1 } } });
    onEvent({ type: 'progress', completed: index + 1 });
  }
}
