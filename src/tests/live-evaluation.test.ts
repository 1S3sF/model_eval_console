import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getResultScore, summarizeResults } from '../core/evaluation.ts';
import { parseJudgeVerdict } from '../core/judge.ts';
import { buildReportFacts, parseWrittenReport } from '../core/report-writer.ts';
import { applyExternalScores, buildScoreSheetRows, SCORE_SHEET_COLUMNS, type SheetCell } from '../core/score-sheet.ts';
import { workspaceReducer } from '../core/workspace.ts';
import { decodeWorkspace } from '../adapters/browser-storage.ts';
import { parseModelConnection } from '../adapters/model-connection.ts';
import { createDemoGateway } from '../adapters/demo-gateway.ts';
import { createLiveEvaluationGateway } from '../adapters/live-evaluation-gateway.ts';
import { buildDemoDataset, buildDemoPredictions, buildDemoReport, buildDemoScores } from '../adapters/demo-fixtures.ts';
import { createSeedWorkspace, DEFAULT_SETTINGS } from '../adapters/seed-workspace.ts';
import { DEFAULT_DATASET_CONFIG } from '../core/datasets.ts';
import { DEFAULT_REPORT_SETTINGS } from '../core/report-document.ts';
import type { EvaluationReport, ScoredSample } from '../types/workbench.ts';

function buildReport(passThreshold = 80): EvaluationReport {
  const dataset = buildDemoDataset({ config: { ...DEFAULT_DATASET_CONFIG, sampleCount: 20 }, id: 'live' });
  const results = buildDemoScores({ samples: dataset.evaluationSamples, predictions: buildDemoPredictions(dataset.evaluationSamples) });
  return { ...buildDemoReport({ runId: 'live', dataset, model: DEFAULT_SETTINGS.model, results, passThreshold }), isDemo: false };
}

function buildSheet(report: EvaluationReport, manual: Record<string, Partial<Record<typeof SCORE_SHEET_COLUMNS[number], SheetCell>>>): SheetCell[][] {
  const rows = buildScoreSheetRows(report).map(row => [...row.cells]);
  for (const row of rows) {
    for (const [column, value] of Object.entries(manual[String(row[0])] ?? {})) row[SCORE_SHEET_COLUMNS.indexOf(column as typeof SCORE_SHEET_COLUMNS[number])] = value;
  }
  return [[...SCORE_SHEET_COLUMNS], ...rows];
}

test('judge verdict accepts fenced JSON and rejects out-of-range scores or missing feedback', () => {
  const verdict = parseJudgeVerdict('```json\n{"accuracy":90,"completeness":70,"relevance":85,"feedback":"缺少步骤","tags":[{"label":"回答不完整","reason":"漏了第二步"}]}\n```');
  assert.deepEqual(verdict.scores, { accuracy: 90, completeness: 70, relevance: 85 });
  assert.deepEqual(verdict.autoTags, [{ label: '回答不完整', reason: '漏了第二步' }]);
  assert.throws(() => parseJudgeVerdict('{"accuracy":120,"completeness":70,"relevance":85,"feedback":"x"}'), /0–100/);
  assert.throws(() => parseJudgeVerdict('{"accuracy":90,"completeness":70,"relevance":85}'), /评分说明/);
  assert.throws(() => parseJudgeVerdict('好的，评分如下'), /有效 JSON/);
});

test('writer output must cover every custom section and give recommendations', () => {
  const sections = [{ id: 'risk', title: '风险提示' }];
  const written = parseWrittenReport('{"conclusion":"整体良好","recommendations":["补充边界样本"],"sections":{"risk":"注意事实核验"}}', sections);
  assert.equal(written.customContent.risk, '注意事实核验');
  assert.throws(() => parseWrittenReport('{"conclusion":"整体良好","recommendations":["补充"]}', sections), /自定义章节/);
  assert.throws(() => parseWrittenReport('{"conclusion":"整体良好","recommendations":[]}', []), /改进建议/);
});

test('report facts send only failing samples, lowest first', () => {
  const report = buildReport(85);
  const facts = buildReportFacts({ topic: report.topic, model: report.model, metrics: report.metrics, results: report.results, passThreshold: 85 });
  assert.ok(facts.weakSamples.length > 0);
  assert.ok(facts.weakSamples.every(sample => sample.score < 85));
  assert.deepEqual(facts.weakSamples.map(sample => sample.score), [...facts.weakSamples.map(sample => sample.score)].sort((a, b) => a - b));
});

test('custom pass threshold and external overall scores drive metrics', () => {
  const report = buildReport();
  const strict = summarizeResults(report.results, 95);
  const loose = summarizeResults(report.results, 60);
  assert.ok(strict.passedCount < loose.passedCount);
  const overridden: ScoredSample[] = report.results.map(sample => ({ ...sample, externalScore: 10 }));
  assert.equal(summarizeResults(overridden, 80).passedCount, 0);
  assert.equal(summarizeResults(overridden, 80).overall, 10);
});

test('score sheet marks failing rows by the report threshold', () => {
  const report = buildReport(90);
  const rows = buildScoreSheetRows(report);
  rows.forEach((row, index) => assert.equal(row.passed, getResultScore(report.results[index]) >= 90));
  assert.equal(rows[0].cells.length, SCORE_SHEET_COLUMNS.length);
});

test('external sheet applies overall-only, full-dimension and tag columns; untouched rows stay', () => {
  const report = buildReport();
  const [first, second, third] = report.results;
  const { results, updatedCount } = applyExternalScores(report, buildSheet(report, {
    [first.id]: { 人工综合得分: 42, 人工评语: '事实错误', 人工标签: '事实错误、待核实' },
    [second.id]: { 人工准确性: 100, 人工完整性: 90, 人工相关性: 80 },
  }));
  assert.equal(updatedCount, 2);
  assert.equal(results[0].externalScore, 42);
  assert.equal(results[0].feedback, '事实错误');
  assert.deepEqual(results[0].manualTags, ['事实错误', '待核实']);
  assert.deepEqual(results[1].scores, { accuracy: 100, completeness: 90, relevance: 80 });
  assert.equal(results[1].externalScore, undefined);
  assert.equal(results[1].scoreSource, 'external');
  assert.deepEqual(results[2], third);
});

test('external sheet rejects partial dimensions, foreign samples and foreign templates', () => {
  const report = buildReport();
  const id = report.results[0].id;
  assert.throws(() => applyExternalScores(report, buildSheet(report, { [id]: { 人工准确性: 90 } })), /三项都填/);
  assert.throws(() => applyExternalScores(report, buildSheet(report, { [id]: { 人工综合得分: 'abc' } })), /0–100/);
  const foreign = buildSheet(report, {}); foreign[1][0] = 'unknown';
  assert.throws(() => applyExternalScores(report, foreign), /不属于当前报告/);
  assert.throws(() => applyExternalScores(report, [['问题', '答案']]), /缺少列/);
  assert.equal(applyExternalScores(report, buildSheet(report, {})).updatedCount, 0);
});

test('importing scores recomputes metrics with the report threshold and survives storage', () => {
  const state = createSeedWorkspace();
  const report = { ...buildReport(90), id: 'imported' };
  const withReport = { ...state, reports: [report, ...state.reports] };
  const results = report.results.map(sample => ({ ...sample, externalScore: 95, scoreSource: 'external' as const }));
  const next = workspaceReducer(withReport, { type: 'report-scores', reportId: 'imported', results });
  assert.equal(next.reports[0].metrics.passedCount, results.length);
  const decoded = decodeWorkspace(JSON.stringify(next));
  assert.equal(decoded.warning, '');
  assert.equal(decoded.state.reports[0].isDemo, false);
  assert.equal(decoded.state.reports[0].passThreshold, 90);
});

test('stored model connection keeps the saved key only for the same address', () => {
  const previous = { name: 'v1', baseUrl: 'https://ark.example.com/api/v3', modelId: 'ep-1', apiKey: 'secret' };
  assert.equal(parseModelConnection({ baseUrl: previous.baseUrl, modelId: 'ep-2', apiKey: '' }, previous).apiKey, 'secret');
  assert.equal(parseModelConnection({ baseUrl: 'https://other.example.com/v1', apiKey: '' }, previous).apiKey, '');
  assert.throws(() => parseModelConnection({ baseUrl: 'ftp://x' }), /HTTP/);
});

test('demo gateway refuses real datasets', async () => {
  const dataset = { ...buildDemoDataset({ config: { ...DEFAULT_DATASET_CONFIG, sampleCount: 10 } }), isDemo: false };
  await assert.rejects(createDemoGateway().inferSamples({ dataset, model: DEFAULT_SETTINGS.model, onProgress() {} }), /真实评测流程/);
});

test('live gateway keeps sample order under concurrency and writes a live report', async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push(body.stage);
    const reply = body.stage === 'infer' ? { answer: `答：${body.question}` }
      : body.stage === 'score' ? { scores: { accuracy: 90, completeness: 80, relevance: 70 }, feedback: '可', autoTags: [] }
        : { conclusion: '结论', recommendations: ['建议'], customContent: {}, writer: { name: '写手', baseUrl: 'https://w', modelId: 'w1', configured: true } };
    await new Promise(resolve => setTimeout(resolve, Math.random() * 5));
    return new Response(JSON.stringify(reply), { status: 200 });
  }) as typeof fetch;
  try {
    const dataset = { ...buildDemoDataset({ config: { ...DEFAULT_DATASET_CONFIG, sampleCount: 10 } }), isDemo: false };
    const gateway = createLiveEvaluationGateway();
    const progress: number[] = [];
    const predictions = await gateway.inferSamples({ dataset, model: DEFAULT_SETTINGS.model, onProgress: value => progress.push(value) });
    assert.deepEqual(predictions.map(item => item.sampleId), dataset.evaluationSamples.map(sample => sample.id));
    assert.equal(progress.at(-1), dataset.evaluationSamples.length);
    const results = await gateway.scoreSamples({ dataset, predictions, onProgress() {} });
    assert.ok(results.every(result => result.scoreSource === 'judge' && result.answer.startsWith('答：')));
    const report = await gateway.writeReport({ runId: 'r', dataset, model: DEFAULT_SETTINGS.model, results, passThreshold: 80, settings: DEFAULT_REPORT_SETTINGS });
    assert.equal(report.isDemo, false);
    assert.equal(report.document?.mode, 'live');
    assert.equal(report.document?.writer.name, '写手');
    assert.equal(calls.filter(stage => stage === 'report').length, 1);
  } finally { globalThis.fetch = original; }
});
