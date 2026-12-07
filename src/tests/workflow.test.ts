import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_DATASET_CONFIG, serializeDataset, validateDatasetConfig } from '../core/datasets.ts';
import { getRecommendations, getSampleScore, summarizeResults } from '../core/evaluation.ts';
import { createRun, getRunProgress, recoverRuns } from '../core/tasks.ts';
import { workspaceReducer } from '../core/workspace.ts';
import { validateSettings } from '../core/settings.ts';
import { decodeWorkspace } from '../adapters/browser-storage.ts';
import { buildDemoDataset, buildDemoPredictions, buildDemoReport, buildDemoScores } from '../adapters/demo-fixtures.ts';
import { createSeedWorkspace, DEFAULT_SETTINGS } from '../adapters/seed-workspace.ts';
import { executeWorkflow } from '../services/run-workflow.ts';
import type { RunRequest, ScoredSample, WorkbenchGateway, WorkflowEvent } from '../types/workbench.ts';

function createInstantGateway(): WorkbenchGateway {
  return {
    async generateDataset(config) { return buildDemoDataset({ config }); },
    async inferSamples({ dataset, onProgress }) {
      onProgress(dataset.evaluationSamples.length);
      return buildDemoPredictions(dataset.evaluationSamples);
    },
    async scoreSamples({ dataset, predictions }) { return buildDemoScores({ samples: dataset.evaluationSamples, predictions }); },
    async writeReport(options) { return buildDemoReport(options); },
  };
}

test('data split preserves all samples, disjoint identities/questions and reproducible holdout', () => {
  const dataset = buildDemoDataset({ config: { ...DEFAULT_DATASET_CONFIG, sampleCount: 101 }, id: 'split-check' });
  const second = buildDemoDataset({ config: dataset.config, id: dataset.id });
  assert.equal(dataset.trainingSamples.length, 81);
  assert.equal(dataset.evaluationSamples.length, 20);
  const trainingIds = new Set(dataset.trainingSamples.map(sample => sample.id));
  const trainingQuestions = new Set(dataset.trainingSamples.map(sample => sample.question));
  assert(dataset.evaluationSamples.every(sample => !trainingIds.has(sample.id) && !trainingQuestions.has(sample.question)));
  assert.deepEqual(dataset.evaluationSamples, second.evaluationSamples);
  assert(new Set(dataset.evaluationSamples.map(sample => sample.category)).size >= 4);
});

test('JSONL exports exactly the selected samples with demo provenance', () => {
  const dataset = buildDemoDataset({ config: DEFAULT_DATASET_CONFIG });
  const trainingRows: unknown[] = serializeDataset(dataset, 'train').trim().split('\n').map(row => JSON.parse(row));
  const evaluationRows: unknown[] = serializeDataset(dataset, 'evaluation').trim().split('\n').map(row => JSON.parse(row));
  assert.deepEqual(trainingRows, dataset.trainingSamples.map(sample => ({ id: sample.id,
    messages: [{ role: 'user', content: sample.question }, { role: 'assistant', content: sample.referenceAnswer }], is_demo: true })));
  assert.deepEqual(evaluationRows, dataset.evaluationSamples.map(sample => ({ id: sample.id, question: sample.question,
    reference_answer: sample.referenceAnswer, category: sample.category, is_demo: true })));
});

test('metrics come from per-sample scores, including the exact pass boundary', () => {
  const sample = buildDemoDataset({ config: DEFAULT_DATASET_CONFIG }).evaluationSamples[0];
  const results: ScoredSample[] = [
    { ...sample, id: 'passed', answer: 'answer', scores: { accuracy: 90, completeness: 80, relevance: 70 }, feedback: '' },
    { ...sample, id: 'weak', answer: 'answer', scores: { accuracy: 60, completeness: 50, relevance: 40 }, feedback: '' },
  ];
  assert.equal(getSampleScore(results[0].scores), 80);
  assert.deepEqual(summarizeResults(results), {
    accuracy: 75, completeness: 65, relevance: 55, overall: 65, passedCount: 1, passRate: 50, sampleCount: 2,
  });
  assert.throws(() => summarizeResults([]), /评测结果为空/);
});

test('all-passed reports recommend broader coverage instead of inventing weak samples', () => {
  const sample = buildDemoDataset({ config: DEFAULT_DATASET_CONFIG }).evaluationSamples[0];
  const metrics = summarizeResults([{ ...sample, answer: 'answer',
    scores: { accuracy: 95, completeness: 90, relevance: 93 }, feedback: '' }]);
  const recommendations = getRecommendations(metrics);
  assert(recommendations.some(recommendation => recommendation.includes('全部通过')));
  assert(recommendations.every(recommendation => !recommendation.includes('针对 0 条')));
});

test('pipeline passes newly generated holdout and model snapshot through every stage', async () => {
  const request: RunRequest = { kind: 'pipeline', config: { ...DEFAULT_DATASET_CONFIG, topic: '测试主题' },
    model: { name: '测试模型', baseUrl: '', modelId: 'snapshot-model' } };
  const run = createRun(request);
  let state = { ...createSeedWorkspace(), runs: [run] };
  const events: WorkflowEvent[] = [];
  await executeWorkflow({ gateway: createInstantGateway(), runId: run.id, request, onEvent(event) {
    events.push(event);
    state = workspaceReducer(state, { type: 'event', runId: run.id, event });
  } });
  state = workspaceReducer(state, { type: 'finish', runId: run.id });
  assert.deepEqual(events.filter(event => event.type === 'stage').map(event => event.stage), ['generate', 'infer', 'score', 'report']);
  const dataset = state.datasets[0];
  const report = state.reports[0];
  assert.equal(dataset.config.topic, '测试主题');
  assert.equal(report.datasetId, dataset.id);
  assert.equal(report.runId, run.id);
  assert.equal(report.model.modelId, 'snapshot-model');
  assert.deepEqual(report.results.map(result => result.id), dataset.evaluationSamples.map(sample => sample.id));
  assert.deepEqual(report.metrics, summarizeResults(report.results));
  assert.equal(state.runs[0].reportId, report.id);
  assert.equal(getRunProgress(state.runs[0]), 100);
});

test('standalone evaluation retains chosen dataset and skips data generation', async () => {
  const dataset = buildDemoDataset({ config: { ...DEFAULT_DATASET_CONFIG, topic: '独立评测' } });
  const events: WorkflowEvent[] = [];
  const gateway = createInstantGateway();
  gateway.generateDataset = async () => { throw new Error('独立评测不得生成新数据'); };
  await executeWorkflow({ gateway, runId: 'standalone', request: { kind: 'evaluate', dataset, model: DEFAULT_SETTINGS.model },
    onEvent: event => events.push(event) });
  assert.deepEqual(events.filter(event => event.type === 'stage').map(event => event.stage), ['infer', 'score', 'report']);
  const reportEvent = events.find(event => event.type === 'report');
  assert.equal(reportEvent?.report.datasetId, dataset.id);
});

test('generation-only run never calls inference or creates a report', async () => {
  const events: WorkflowEvent[] = [];
  const gateway = createInstantGateway();
  gateway.inferSamples = async () => { throw new Error('数据生成不应调用模型'); };
  await executeWorkflow({ gateway, runId: 'generation', request: { kind: 'generate', config: DEFAULT_DATASET_CONFIG },
    onEvent: event => events.push(event) });
  assert.equal(events.filter(event => event.type === 'dataset').length, 1);
  assert.equal(events.filter(event => event.type === 'report').length, 0);
});

test('inference failure stops scoring/report and reducer keeps the generated dataset for retry', async () => {
  const request: RunRequest = { kind: 'pipeline', config: DEFAULT_DATASET_CONFIG, model: DEFAULT_SETTINGS.model };
  const run = createRun(request);
  let state = workspaceReducer(createSeedWorkspace(), { type: 'start', run });
  const previousReportCount = state.reports.length;
  const previousDatasetCount = state.datasets.length;
  const gateway = createInstantGateway();
  gateway.inferSamples = async () => { throw new Error('模拟模型不可用'); };
  await assert.rejects(executeWorkflow({ gateway, runId: run.id, request,
    onEvent: event => { state = workspaceReducer(state, { type: 'event', runId: run.id, event }); } }), /模拟模型不可用/);
  state = workspaceReducer(state, { type: 'fail', runId: run.id, error: '模拟模型不可用' });
  assert.equal(state.datasets.length, previousDatasetCount + 1);
  assert.equal(state.reports.length, previousReportCount);
  assert.equal(state.runs[0].status, 'failed');
  assert.equal(state.runs[0].request, request);
});

test('incomplete scoring cannot produce a misleading completed report', async () => {
  const dataset = buildDemoDataset({ config: DEFAULT_DATASET_CONFIG });
  const events: WorkflowEvent[] = [];
  const gateway = createInstantGateway();
  const scoreSamples = gateway.scoreSamples;
  gateway.scoreSamples = async options => (await scoreSamples(options)).slice(1);
  await assert.rejects(executeWorkflow({ gateway, runId: 'partial', request: { kind: 'evaluate', dataset, model: DEFAULT_SETTINGS.model },
    onEvent: event => events.push(event) }), /评分结果与评测集不一致/);
  assert.equal(events.filter(event => event.type === 'report').length, 0);
});

test('invalid inputs fail before contacting a data adapter', async () => {
  const gateway = createInstantGateway();
  gateway.generateDataset = async () => { throw new Error('不得调用生成器'); };
  const invalid = { ...DEFAULT_DATASET_CONFIG, topic: '  ' };
  assert.match(validateDatasetConfig(invalid) ?? '', /主题/);
  assert.match(validateDatasetConfig({ ...DEFAULT_DATASET_CONFIG, sampleCount: 10.5 }) ?? '', /整数/);
  assert.match(validateDatasetConfig({ ...DEFAULT_DATASET_CONFIG, sampleCount: 1001 }) ?? '', /整数/);
  await assert.rejects(executeWorkflow({ gateway, runId: 'invalid', request: { kind: 'generate', config: invalid }, onEvent() {} }), /主题/);
});

test('restoring workspace interrupts only unfinished tasks and keeps completed artifacts', () => {
  const seed = createSeedWorkspace();
  const running = createRun({ kind: 'pipeline', config: DEFAULT_DATASET_CONFIG, model: DEFAULT_SETTINGS.model });
  const snapshot = { ...seed, runs: [running, ...seed.runs] };
  const loaded = decodeWorkspace(JSON.stringify(snapshot));
  assert.equal(loaded.canPersist, true);
  assert.equal(loaded.warning, '');
  assert.equal(loaded.state.runs[0].status, 'interrupted');
  assert.equal(loaded.state.runs[1].status, 'succeeded');
  assert.deepEqual(loaded.state.datasets, seed.datasets);
  assert.deepEqual(loaded.state.reports, seed.reports);
  assert.equal(recoverRuns(seed.runs)[0].status, 'succeeded');
});

test('corrupt/incompatible history opens temporary workspace without overwriting old storage', () => {
  assert.equal(decodeWorkspace(null).canPersist, true);
  assert.equal(decodeWorkspace('{broken').canPersist, false);
  assert.match(decodeWorkspace(JSON.stringify({ version: 2 })).warning, /原始记录已保留/);
  const seed = createSeedWorkspace();
  const invalidSample = { ...seed, datasets: [{ ...seed.datasets[0], evaluationSamples: [null] }] };
  assert.equal(decodeWorkspace(JSON.stringify(invalidSample)).canPersist, false);
});

test('connection settings allow empty demo endpoints but reject invalid protocols and credentials', () => {
  assert.equal(validateSettings(DEFAULT_SETTINGS), undefined);
  assert.match(validateSettings({ ...DEFAULT_SETTINGS, difyBaseUrl: 'ftp://example.com' }) ?? '', /HTTP/);
  assert.match(validateSettings({ ...DEFAULT_SETTINGS, difyBaseUrl: 'https://name:secret@example.com' }) ?? '', /账号密码/);
  assert.match(validateSettings({ ...DEFAULT_SETTINGS, model: { ...DEFAULT_SETTINGS.model, name: ' ' } }) ?? '', /模型显示名称/);
});
