import { validateDatasetConfig } from '../core/datasets.ts';
import { hasValidSampleTags } from '../core/sample-tags.ts';
import { isValidScore } from '../core/evaluation.ts';
import { isDifyFormConfig } from '../core/dify-fields.ts';
import { isChatSession, isEvaluationSource, isReportDocument, isReportSettings } from './extension-schema.ts';
import { isRecord } from '../utils/guards.ts';
import type { ConnectionSettings, Dataset, DatasetConfig, DimensionScores, EvaluationReport, ModelConnection,
  QuestionSample, RunRequest, ScoredSample, WorkflowRun, WorkspaceState } from '../types/workbench.ts';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isArrayOf<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}

function isModel(value: unknown): value is ModelConnection {
  return isRecord(value) && typeof value.name === 'string'
    && typeof value.baseUrl === 'string' && typeof value.modelId === 'string';
}

function isConfig(value: unknown): value is DatasetConfig {
  if (!isRecord(value) || typeof value.topic !== 'string' || typeof value.requirements !== 'string'
    || !isFiniteNumber(value.sampleCount) || !isFiniteNumber(value.trainRatio)) return false;
  return !validateDatasetConfig({ topic: value.topic, requirements: value.requirements,
    sampleCount: value.sampleCount, trainRatio: value.trainRatio })
    && [value.role, value.scenario].every(field => field === undefined || typeof field === 'string')
    && (value.dify === undefined || isDifyFormConfig(value.dify))
    && (value.purpose === undefined || value.purpose === 'evaluation');
}

function isSample(value: unknown): value is QuestionSample {
  return isRecord(value) && typeof value.id === 'string' && typeof value.question === 'string'
    && typeof value.referenceAnswer === 'string' && typeof value.category === 'string';
}

function isDataset(value: unknown): value is Dataset {
  if (!isRecord(value) || typeof value.id !== 'string' || !isConfig(value.config)
    || !isDateString(value.createdAt) || typeof value.isDemo !== 'boolean'
    || !isArrayOf(value.trainingSamples, isSample) || !isArrayOf(value.evaluationSamples, isSample)) return false;
  const samples = [...value.trainingSamples, ...value.evaluationSamples];
  return (value.isDemo || (((value.config.purpose==='evaluation'&&value.config.trainRatio===0&&value.trainingSamples.length===0)||(value.config.purpose===undefined&&value.config.trainRatio===1&&value.evaluationSamples.length===0)) && isRecord(value.source) && value.source.kind === 'dify' && Array.isArray(value.source.messageIds) && value.source.messageIds.every(id => typeof id === 'string')))
    && samples.length === value.config.sampleCount
    && new Set(samples.map(sample => sample.id)).size === samples.length
    && (value.evaluationSource === undefined || isEvaluationSource(value.evaluationSource))
    && (value.generation === undefined || (isRecord(value.generation)
      && ['single', 'batch'].includes(String(value.generation.mode))
      && [value.generation.batchId, value.generation.filename].every(field => field === undefined || typeof field === 'string')
      && (value.generation.row === undefined || isFiniteNumber(value.generation.row))));
}

function isScores(value: unknown): value is DimensionScores {
  return isRecord(value) && ['accuracy', 'completeness', 'relevance'].every(key => {
    const score = value[key];
    return isFiniteNumber(score) && score >= 0 && score <= 100;
  });
}

function isScoredSample(value: unknown): value is ScoredSample {
  return isSample(value) && isRecord(value) && typeof value.answer === 'string'
    && typeof value.feedback === 'string' && isScores(value.scores) && hasValidSampleTags(value)
    && (value.scoreSource === undefined || value.scoreSource === 'judge' || value.scoreSource === 'external')
    && (value.externalScore === undefined || isValidScore(value.externalScore));
}

function isReport(value: unknown): value is EvaluationReport {
  if (!isRecord(value) || !isRecord(value.metrics)) return false;
  const metrics = value.metrics;
  return isRecord(value) && typeof value.id === 'string' && typeof value.runId === 'string'
    && typeof value.datasetId === 'string' && typeof value.topic === 'string'
    && isDateString(value.createdAt) && isModel(value.model) && typeof value.isDemo === 'boolean'
    && (value.passThreshold === undefined || isValidScore(value.passThreshold))
    && isArrayOf(value.results, isScoredSample) && value.results.length > 0
    && isScores(metrics)
    && ['overall', 'passRate', 'passedCount', 'sampleCount'].every(key => isFiniteNumber(metrics[key]))
    && typeof value.conclusion === 'string'
    && isArrayOf(value.recommendations, (item): item is string => typeof item === 'string')
    && (value.document === undefined || isReportDocument(value.document))
    && (value.evaluationSource === undefined || isEvaluationSource(value.evaluationSource));
}

function isRequest(value: unknown): value is RunRequest {
  if (!isRecord(value)) return false;
  if (value.kind === 'generate') return isConfig(value.config) && (value.source === undefined || value.source === 'dify');
  if (value.kind === 'batch') return isArrayOf(value.configs, isConfig) && value.configs.length > 0
    && value.configs.length <= 50 && typeof value.filename === 'string' && (value.source === undefined || value.source === 'dify');
  if (value.kind === 'pipeline') return isConfig(value.config) && isModel(value.model)
    && (value.source === undefined || (value.source === 'dify' && isConfig(value.evaluationConfig) && isValidScore(value.passThreshold)));
  return value.kind === 'evaluate' && isDataset(value.dataset) && isModel(value.model)
    && (value.passThreshold === undefined || isValidScore(value.passThreshold));
}

function isRun(value: unknown): value is WorkflowRun {
  return isRecord(value) && typeof value.id === 'string' && typeof value.title === 'string'
    && ['generate', 'batch', 'evaluate', 'pipeline'].includes(String(value.kind))
    && ['running', 'succeeded', 'failed', 'interrupted'].includes(String(value.status))
    && isRequest(value.request) && isDateString(value.createdAt)
    && (value.finishedAt === undefined || isDateString(value.finishedAt))
    && ['generate', 'infer', 'score', 'report'].includes(String(value.stage))
    && isFiniteNumber(value.completed) && isFiniteNumber(value.total) && typeof value.isDemo === 'boolean'
    && [value.datasetId, value.reportId, value.error].every(field => field === undefined || typeof field === 'string')
    && Array.isArray(value.stages) && value.stages.every(stage => isRecord(stage)
      && ['generate', 'infer', 'score', 'report'].includes(String(stage.name)) && isDateString(stage.startedAt)
      && (stage.finishedAt === undefined || isDateString(stage.finishedAt)));
}

function isSettings(value: unknown): value is ConnectionSettings {
  return isRecord(value) && typeof value.difyBaseUrl === 'string' && typeof value.generationWorkflow === 'string'
    && typeof value.reportWorkflow === 'string' && isModel(value.model)
    && [value.generationInputs, value.generationOutputs].every(field => field === undefined || typeof field === 'string')
    && (value.scoringSource === undefined || ['unconfigured', 'dify', 'report-model'].includes(String(value.scoringSource)))
    && (value.evaluationDify === undefined || (isRecord(value.evaluationDify)
      && typeof value.evaluationDify.baseUrl === 'string' && typeof value.evaluationDify.inputExample === 'string'
      && typeof value.evaluationDify.outputExample === 'string'));
}

export function isWorkspaceState(value: unknown): value is WorkspaceState {
  return isRecord(value) && value.version === 1 && isArrayOf(value.datasets, isDataset)
    && isArrayOf(value.reports, isReport) && isArrayOf(value.runs, isRun) && isSettings(value.settings)
    && isArrayOf(value.evaluationSets, isDataset) && isReportSettings(value.reportSettings)
    && isArrayOf(value.chats, isChatSession);
}
