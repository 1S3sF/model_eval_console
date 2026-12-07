import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { parseGenerationCsv } from '../adapters/csv-generation.ts';
import { buildDemoDataset, buildDemoPredictions, buildDemoReport, buildDemoScores } from '../adapters/demo-fixtures.ts';
import { createDemoEvaluationSet } from '../adapters/demo-evaluation-set.ts';
import { decodeWorkspace } from '../adapters/browser-storage.ts';
import { createSeedWorkspace, DEFAULT_SETTINGS } from '../adapters/seed-workspace.ts';
import { requestModelAnswer, ModelRequestError } from '../adapters/openai-compatible.ts';
import { DEFAULT_DATASET_CONFIG } from '../core/datasets.ts';
import { buildConversationMessages, extractChatAnswer, getChatEndpoint, isChatOriginAllowed, parseChatPayload, selectChatContext, type WireMessage } from '../core/chat.ts';
import { DEFAULT_REPORT_SETTINGS, getReportSections, serializeReportMarkdown, validateReportSettings } from '../core/report-document.ts';
import { executeWorkflow } from '../services/run-workflow.ts';
import type { WorkbenchGateway, WorkflowEvent } from '../types/workbench.ts';

function createGateway(): WorkbenchGateway {
  return { async generateDataset(config) { return buildDemoDataset({ config }); },
    async inferSamples({ dataset }) { return buildDemoPredictions(dataset.evaluationSamples); },
    async scoreSamples({ dataset, predictions }) { return buildDemoScores({ samples: dataset.evaluationSamples, predictions }); },
    async writeReport(options) { return buildDemoReport(options); } };
}

test('CSV supports BOM, quoted commas/newlines and optional columns', () => {
  const configs = parseGenerationCsv('\ufeff角色,条数,场景选择,主题,生成要求\r\n客服助手,20,"退换货,物流",售后问答,"回答清晰\n包含实例"\r\n');
  assert.equal(configs.length, 1); assert.equal(configs[0].scenario, '退换货,物流');
  assert.equal(configs[0].requirements, '回答清晰\n包含实例'); assert.equal(configs[0].sampleCount, 20);
  assert.throws(() => parseGenerationCsv('角色,条数\n客服,20'), /必须包含/);
  assert.throws(() => parseGenerationCsv('角色,条数,场景选择\n客服,9,售后'), /整数/);
  assert.throws(() => parseGenerationCsv('角色,条数,场景选择\n客服,20,售后,多一列'), /列数/);
});

test('batch generation keeps one dataset per row with batch and row provenance', async () => {
  const events: WorkflowEvent[] = [];
  const configs = parseGenerationCsv('角色,条数,场景选择\n客服,20,售后\n教师,30,辅导');
  await executeWorkflow({ gateway: createGateway(), runId: 'batch-test', request: { kind: 'batch', configs, filename: 'input.csv' }, onEvent: event => events.push(event) });
  const datasets = events.filter(event => event.type === 'dataset').map(event => event.dataset);
  assert.equal(datasets.length, 2); assert.equal(datasets[0].config.sampleCount, 20);
  assert.deepEqual(datasets.map(dataset => dataset.generation?.row), [1, 2]);
  assert(datasets.every(dataset => dataset.generation?.batchId === 'batch-test'));
  assert.equal(events.filter(event => event.type === 'report').length, 0);
  assert.deepEqual(events.filter(event => event.type === 'progress').map(event => event.completed), [1, 2]);
});

test('invalid batch is rejected before generation and partial failure retains earlier dataset events', async () => {
  const gateway = createGateway(); const events: WorkflowEvent[] = []; let calls = 0;
  gateway.generateDataset = async config => { calls++; if (calls === 2) throw new Error('第二组失败'); return buildDemoDataset({ config }); };
  await assert.rejects(executeWorkflow({ gateway, runId: 'invalid-batch', request: { kind: 'batch', filename: 'bad.csv',
    configs: [DEFAULT_DATASET_CONFIG, { ...DEFAULT_DATASET_CONFIG, topic: '' }] }, onEvent: event => events.push(event) }), /第 2 行/);
  assert.equal(calls, 0);
  await assert.rejects(executeWorkflow({ gateway, runId: 'partial-batch', request: { kind: 'batch', filename: 'partial.csv',
    configs: [DEFAULT_DATASET_CONFIG, DEFAULT_DATASET_CONFIG] }, onEvent: event => events.push(event) }), /第二组失败/);
  assert.equal(events.filter(event => event.type === 'dataset').length, 1);
});

test('rewritten evaluation sets use training samples only and preserve source metadata', () => {
  const dataset = buildDemoDataset({ config: DEFAULT_DATASET_CONFIG });
  const source = { kind: 'rewrite' as const, reference: dataset.config.topic, instructions: '变换问题表达', sourceDatasetId: dataset.id };
  const set = createDemoEvaluationSet({ name: '改写评测', count: 10, source, dataset });
  assert.equal(set.trainingSamples.length, 0); assert.equal(set.evaluationSamples.length, 10);
  assert.equal(set.evaluationSource?.sourceDatasetId, dataset.id);
  assert(set.evaluationSamples.every((sample, index) => sample.referenceAnswer === dataset.trainingSamples[index].referenceAnswer && sample.id !== dataset.trainingSamples[index].id));
  assert.throws(() => createDemoEvaluationSet({ name: '超量', count: 100, source, dataset }), /不能超过/);
});

test('knowledge/benchmark creation is evaluation-only and remains explicitly demo', () => {
  const set = createDemoEvaluationSet({ name: '基准评测', count: 5, source: { kind: 'benchmark', reference: '问答基准 · 示例', instructions: '独立评测' } });
  assert.equal(set.evaluationSamples.length, 5); assert.equal(set.config.trainRatio, 0); assert.equal(set.isDemo, true);
  const seed = createSeedWorkspace(); seed.evaluationSets = [set];
  assert.equal(decodeWorkspace(JSON.stringify(seed)).canPersist, true);
});

test('old workspace upgrade preserves datasets/reports and adds independent settings', () => {
  const seed = createSeedWorkspace();
  const legacy = { version: seed.version, datasets: seed.datasets, reports: seed.reports, runs: seed.runs, settings: seed.settings };
  const upgraded = decodeWorkspace(JSON.stringify(legacy));
  assert.equal(upgraded.canPersist, true); assert.deepEqual(upgraded.state.datasets, seed.datasets);
  assert.deepEqual(upgraded.state.reports, seed.reports); assert.deepEqual(upgraded.state.chats, []);
  assert.deepEqual(upgraded.state.reportSettings, DEFAULT_REPORT_SETTINGS);
});

test('report Markdown respects enabled sections, renamed titles and ordering', () => {
  const dataset = buildDemoDataset({ config: DEFAULT_DATASET_CONFIG });
  const report = buildDemoReport({ runId: 'report-test', dataset, model: DEFAULT_SETTINGS.model,
    results: buildDemoScores({ samples: dataset.evaluationSamples, predictions: buildDemoPredictions(dataset.evaluationSamples) }) });
  report.document = { writer: DEFAULT_REPORT_SETTINGS.writer, generatedAt: new Date().toISOString(), mode: 'demo', sections: [
    { id: 'a', title: '我的结论', kind: 'recommendations', enabled: true },
    { id: 'b', title: '不应导出', kind: 'samples', enabled: false },
    { id: 'c', title: '评测信息', kind: 'information', enabled: true },
  ] };
  const markdown = serializeReportMarkdown(report);
  assert(markdown.indexOf('## 1. 我的结论') < markdown.indexOf('## 2. 评测信息'));
  assert(!markdown.includes('不应导出')); assert.equal(getReportSections(report).length, 2);
  assert.match(validateReportSettings({ ...DEFAULT_REPORT_SETTINGS, sections: [] }) ?? '', /至少/);
});

test('chat protocol resolves Base URL/full endpoint and accepts text content blocks', () => {
  assert.equal(getChatEndpoint('https://example.com/v1/'), 'https://example.com/v1/chat/completions');
  assert.equal(getChatEndpoint('http://localhost:8080/v1/chat/completions'), 'http://localhost:8080/v1/chat/completions');
  assert.throws(() => getChatEndpoint('file:///tmp/model'), /HTTP/);
  assert.throws(() => getChatEndpoint('https://user:secret@example.com'), /账号密码/);
  assert.equal(extractChatAnswer({ choices: [{ message: { content: [{ type: 'text', text: '你好' }, { type: 'text', text: '，模型。' }] } }] }), '你好，模型。');
  assert.throws(() => extractChatAnswer({ choices: [] }), /协议/);
  assert.throws(() => parseChatPayload({ model: DEFAULT_SETTINGS.model, messages: [] }), /模型/);
});

test('chat origin follows original HTTP Host instead of framework-normalized localhost', () => {
  assert(isChatOriginAllowed({ origin: 'http://127.0.0.1:3026', host: '127.0.0.1:3026', requestUrl: 'http://localhost:3026/api/chat' }));
  assert(!isChatOriginAllowed({ origin: 'https://other.example', host: '127.0.0.1:3026', requestUrl: 'http://localhost:3026/api/chat' }));
});

test('address-only chat sends conversation without a model ID or injected system prompt', async context => {
  let received: Record<string, unknown> = {};
  const server = createServer(async (request, response) => {
    let body = ''; for await (const chunk of request) body += chunk.toString();
    received = JSON.parse(body) as Record<string, unknown>;
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ choices: [{ message: { content: '地址接入成功' } }] }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  context.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address(); assert(address && typeof address === 'object');
  const messages = buildConversationMessages([{ id: 'question', role: 'user', content: '你好' }]);
  const payload = parseChatPayload({ model: { baseUrl: `http://127.0.0.1:${address.port}/v1` }, messages });
  assert.equal(payload.model.modelId, '');
  assert.equal(await requestModelAnswer(payload, AbortSignal.timeout(5000)), '地址接入成功');
  assert.equal(Object.hasOwn(received, 'model'), false);
  assert.deepEqual(received.messages, [{ role: 'user', content: '你好' }]);
});

test('long conversation retains system instructions and latest user question within context limit', () => {
  const history: WireMessage[] = [{ role: 'system', content: '保持简洁' },
    ...Array.from({ length: 51 }, (_, index) => ({ role: index % 2 === 0 ? 'user' as const : 'assistant' as const, content: `message-${index}` }))];
  const selected = selectChatContext(history);
  assert.equal(selected.length, 40); assert.equal(selected[0].role, 'system');
  assert.equal(selected.at(-1)?.content, 'message-50');
});

test('real HTTP adapter forwards model/messages/auth and redacts upstream authentication errors', async context => {
  let receivedPath = ''; let receivedModel = ''; let receivedAuth = false;
  const server = createServer(async (request, response) => {
    let body = ''; for await (const chunk of request) body += chunk.toString();
    const payload: { model: string } = JSON.parse(body);
    receivedPath = request.url ?? ''; receivedModel = payload.model; receivedAuth = Boolean(request.headers.authorization);
    response.setHeader('Content-Type', 'application/json');
    if (payload.model === 'unauthorized') { response.writeHead(401); response.end(JSON.stringify({ error: 'secret-must-not-leak' })); return; }
    response.end(JSON.stringify({ choices: [{ message: { content: '来自本地模拟模型的真实 HTTP 响应' } }] }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  context.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address(); assert(address && typeof address === 'object');
  const payload = parseChatPayload({ model: { name: '本地协议测试', baseUrl: `http://127.0.0.1:${address.port}/v1`, modelId: 'test-model' }, apiKey: 'test-key', messages: [{ role: 'user', content: '测试问题' }] });
  assert.match(await requestModelAnswer(payload, AbortSignal.timeout(5000)), /真实 HTTP/);
  assert.equal(receivedPath, '/v1/chat/completions'); assert.equal(receivedModel, 'test-model'); assert.equal(receivedAuth, true);
  await assert.rejects(requestModelAnswer({ ...payload, model: { ...payload.model, modelId: 'unauthorized' } }, AbortSignal.timeout(5000)), error => error instanceof ModelRequestError && error.status === 401 && !error.message.includes('secret-must-not-leak'));
});
