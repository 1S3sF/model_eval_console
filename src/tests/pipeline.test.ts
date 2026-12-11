import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPipelineRequest, splitPipelineCount, type PipelineDraft } from '../core/pipeline.ts';
import { buildTrainingDataset } from '../core/dify-training.ts';
import { workspaceReducer } from '../core/workspace.ts';
import { createRun } from '../core/tasks.ts';
import { decodeWorkspace } from '../adapters/browser-storage.ts';
import { buildDemoPredictions, buildDemoReport, buildDemoScores } from '../adapters/demo-fixtures.ts';
import { createSeedWorkspace, DEFAULT_SETTINGS } from '../adapters/seed-workspace.ts';
import { executeWorkflow } from '../services/run-workflow.ts';
import type { DatasetConfig, QuestionSample, WorkbenchGateway, WorkflowEvent } from '../types/workbench.ts';

const FORM = { inputs: {}, revision: 'r', instructionField: 'role', countField: '', outputField: 'text' };
const MODEL = { name: '客服模型 v1', baseUrl: 'https://ark.example.com/api/v3', modelId: 'ep-1' };

function draft(patch: Partial<PipelineDraft> = {}): PipelineDraft {
  return { topic: '售后问答', requirements: '准确', total: 50, trainRatio: 0.8, passThreshold: 85, training: FORM, evaluation: FORM, ...patch };
}

function samples(prefix: string, count: number): QuestionSample[] {
  return Array.from({ length: count }, (_, index) => ({ id: `${prefix}-${index}`, question: `${prefix} 问题 ${index}`, referenceAnswer: '答案', category: '通用' }));
}

/** 模拟 Dify 与评测网关；evaluationPrefix 控制评测题是否与训练题重复。 */
function createGateway(evaluationPrefix: string, calls: string[]): WorkbenchGateway {
  return {
    async generateDataset(config: DatasetConfig) {
      calls.push(`generate:${config.purpose ?? 'training'}`);
      return buildTrainingDataset({ config, messageIds: [], samples: samples(config.purpose ? evaluationPrefix : '训练', config.sampleCount) });
    },
    async inferSamples({ dataset }) { calls.push('infer'); return buildDemoPredictions(dataset.evaluationSamples); },
    async scoreSamples({ dataset, predictions }) { calls.push('score'); return buildDemoScores({ samples: dataset.evaluationSamples, predictions }); },
    async writeReport(options) { calls.push('report'); return { ...buildDemoReport(options), isDemo: false }; },
  };
}

test('pipeline count split rounds the training share and gives the rest to evaluation', () => {
  assert.deepEqual(splitPipelineCount(50, 0.8), { training: 40, evaluation: 10 });
  assert.deepEqual(splitPipelineCount(15, 0.7), { training: 11, evaluation: 4 });
});

test('pipeline request carries both Dify configs, the target model and the threshold', () => {
  const request = buildPipelineRequest(draft(), MODEL);
  assert.equal(request.kind, 'pipeline');
  assert.ok('source' in request && request.source === 'dify');
  if (!('source' in request)) return;
  assert.equal(request.config.sampleCount, 40); assert.equal(request.config.trainRatio, 1);
  assert.equal(request.evaluationConfig.sampleCount, 10); assert.equal(request.evaluationConfig.purpose, 'evaluation');
  assert.equal(request.passThreshold, 85);
});

test('pipeline request rejects counts outside Dify limits and invalid thresholds', () => {
  assert.throws(() => buildPipelineRequest(draft({ total: 10 }), MODEL), /训练集/);
  assert.throws(() => buildPipelineRequest(draft({ total: 200 }), MODEL), /最多100条/);
  assert.throws(() => buildPipelineRequest(draft({ passThreshold: 120 }), MODEL), /通过线/);
  assert.throws(() => buildPipelineRequest(draft({ topic: ' ' }), MODEL), /主题/);
});

test('live pipeline generates training then evaluation sets before evaluating, and stores all three artifacts', async () => {
  const calls: string[] = []; const events: WorkflowEvent[] = [];
  const request = buildPipelineRequest(draft(), MODEL);
  await executeWorkflow({ gateway: createGateway('评测', calls), runId: 'live-pipeline', request, onEvent: event => events.push(event) });
  assert.deepEqual(calls, ['generate:training', 'generate:evaluation', 'infer', 'score', 'report']);
  const run = createRun(request);
  assert.equal(run.isDemo, false);
  const state = events.reduce((current, event) => workspaceReducer(current, { type: 'event', runId: run.id, event }),
    workspaceReducer(createSeedWorkspace(), { type: 'start', run }));
  assert.equal(state.datasets[0].trainingSamples.length, 40);
  assert.equal(state.evaluationSets[0].evaluationSamples.length, 10);
  assert.equal(state.reports[0].datasetId, state.evaluationSets[0].id);
  assert.equal(state.reports[0].passThreshold, 85);
  assert.equal(decodeWorkspace(JSON.stringify(state)).warning, '');
});

test('evaluation questions duplicating this run\'s training set stop the pipeline before saving or inference', async () => {
  const calls: string[] = []; const events: WorkflowEvent[] = [];
  await assert.rejects(executeWorkflow({ gateway: createGateway('训练', calls), runId: 'overlap',
    request: buildPipelineRequest(draft(), MODEL), onEvent: event => events.push(event) }), /重复/);
  assert.deepEqual(calls, ['generate:training', 'generate:evaluation']);
  assert.equal(events.filter(event => event.type === 'dataset').length, 1);
});

test('demo pipeline requests keep working for existing history', () => {
  const state = createSeedWorkspace();
  assert.ok(state.runs.length > 0);
  assert.equal(createRun({ kind: 'pipeline', config: { topic: 't', requirements: 'r', sampleCount: 10, trainRatio: 0.8 }, model: DEFAULT_SETTINGS.model }).isDemo, true);
});
