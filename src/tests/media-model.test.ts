import assert from 'node:assert/strict';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { renderJsonTemplate } from '../core/media-template.ts';
import { buildSubmitRequest, buildTemplateValues, classifyTaskStatus, readResultLocation } from '../core/media-request.ts';
import { parseGenerationInput, parseMediaTemplate } from '../core/media-model-validation.ts';
import { findMediaPreset, MEDIA_MODEL_PRESETS } from '../core/media-presets.ts';
import { readJsonPath } from '../utils/json-path.ts';
import { parseMediaModelConnection } from '../adapters/media-model-connection.ts';
import { pollMediaTask, previewMediaRequest, submitMediaTask, type MediaJob } from '../adapters/media-generation.ts';
import type { MediaStore, StoredMedia } from '../adapters/media-store.ts';
import type { MediaModelTemplate } from '../types/media-model.ts';

const IMAGE_ID = '00000000-0000-4000-8000-000000000001.png';

function createMemoryStore(): MediaStore & { files: Map<string, StoredMedia> } {
  const files = new Map<string, StoredMedia>([[IMAGE_ID, { bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png' }]]);
  return { files, async save(media) { const id = `00000000-0000-4000-8000-00000000000${files.size + 1}.${media.mimeType === 'video/mp4' ? 'mp4' : 'png'}`; files.set(id, media); return id; },
    async read(id) { const media = files.get(id); if (!media) throw new Error('missing'); return media; } };
}

function presetTemplate(id: string): MediaModelTemplate {
  const preset = findMediaPreset(id);
  assert.ok(preset);
  return preset.template;
}

test('JSON templates substitute whole values, spread arrays, interpolate text and drop missing values', () => {
  const rendered = renderJsonTemplate('{"a":"{{n}}","b":["x","{{...list}}"],"c":"Bearer {{key}}","d":"{{missing}}","e":["{{missing}}"]}',
    { n: 5, list: [1, 2], key: 'k' });
  assert.deepEqual(rendered, { a: 5, b: ['x', 1, 2], c: 'Bearer k', e: [] });
  assert.throws(() => renderJsonTemplate('{"a":"{{...list}}"}', { list: [] }), /只能写在数组里/);
  assert.throws(() => renderJsonTemplate('{bad', {}, '请求体模板'), /请求体模板不是有效的 JSON/);
  assert.equal(JSON.stringify(renderJsonTemplate('{"p":"{{p}}"}', { p: '含"引号"\n换行' })), '{"p":"含\\"引号\\"\\n换行"}');
});

test('JSON paths read nested keys, indexes and wildcards', () => {
  const value = { output: { results: [{ url: 'u' }] }, outputs: { '9': { videos: [{ filename: 'f.mp4' }] } } };
  assert.equal(readJsonPath(value, 'output.results[0].url'), 'u');
  assert.equal(readJsonPath(value, 'outputs.*.videos[0].filename'), 'f.mp4');
  assert.equal(readJsonPath(value, 'output.missing.url'), undefined);
});

test('every preset is a valid template and the Ark preset builds reference image content', () => {
  for (const preset of MEDIA_MODEL_PRESETS.filter(item => item.id !== 'custom')) assert.doesNotThrow(() => parseMediaTemplate(preset.template), preset.id);
  const template = presetTemplate('ark-seedance');
  const values = buildTemplateValues({ apiKey: 'secret', modelId: 'ep-1', input: { prompt: '小猫跳舞', imageIds: [] }, images: ['data:a', 'data:b'], imageItem: template.imageItem });
  const plan = buildSubmitRequest(template, values);
  assert.equal(plan.headers.Authorization, 'Bearer secret');
  const body = JSON.parse(plan.body ?? '');
  assert.equal(body.model, 'ep-1');
  assert.deepEqual(body.content[0], { type: 'text', text: '小猫跳舞' });
  assert.deepEqual(body.content[2], { type: 'image_url', image_url: { url: 'data:b' }, role: 'reference_image' });
});

test('task status and result location follow the template', () => {
  const template = presetTemplate('openai-videos');
  assert.equal(classifyTaskStatus(template, { status: 'in_progress' }, 'v1'), 'running');
  assert.equal(classifyTaskStatus(template, { status: 'COMPLETED' }, 'v1'), 'succeeded');
  assert.equal(classifyTaskStatus(template, { status: 'failed' }, 'v1'), 'failed');
  assert.deepEqual(readResultLocation(template, {}, 'v1'), { kind: 'url', url: 'http://127.0.0.1:4000/v1/videos/v1/content' });
  assert.throws(() => parseMediaTemplate({ ...template, pollUrl: '' }), /异步接口需要/);
});

test('generation input only accepts stored media ids and a bounded image count', () => {
  assert.deepEqual(parseGenerationInput({ prompt: ' p ', imageIds: [IMAGE_ID], duration: '5' }), { prompt: 'p', imageIds: [IMAGE_ID], duration: 5, ratio: undefined });
  assert.throws(() => parseGenerationInput({ prompt: 'p', imageIds: ['../secret.json'] }), /本机上传的图片/);
  assert.throws(() => parseGenerationInput({ prompt: 'p', imageIds: Array(10).fill(IMAGE_ID) }), /最多 9 张/);
  assert.throws(() => parseGenerationInput({ prompt: '  ' }), /提示词/);
});

test('saved connections keep the previous key only for the same submit address', () => {
  const template = presetTemplate('evalstudio');
  const previous = parseMediaModelConnection({ name: 'v1', template, apiKey: 'old' });
  assert.equal(parseMediaModelConnection({ name: 'v2', template, apiKey: '' }, previous).apiKey, 'old');
  assert.equal(parseMediaModelConnection({ name: 'v2', template: { ...template, submitUrl: 'http://other/generate' }, apiKey: '' }, previous).apiKey, '');
});

async function readBody(request: IncomingMessage): Promise<string> {
  let text = ''; for await (const chunk of request) text += chunk; return text;
}

test('async generation submits, polls until done, downloads the video and masks the preview', async () => {
  let polls = 0; let submitted: Record<string, unknown> = {};
  const server = createServer(async (request, response) => {
    if (request.url === '/generate') { submitted = JSON.parse(await readBody(request)); response.end(JSON.stringify({ task_id: 't1' })); return; }
    if (request.url === '/tasks/t1') { polls += 1; response.end(JSON.stringify(polls < 2 ? { status: 'running' } : { status: 'succeeded', result_url: `${base}/files/v.mp4` })); return; }
    if (request.url === '/files/v.mp4') { response.setHeader('Content-Type', 'video/mp4'); response.end(Buffer.from([9, 9, 9])); return; }
    response.statusCode = 404; response.end('{}');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const template = { ...presetTemplate('evalstudio'), submitUrl: `${base}/generate`, pollUrl: `${base}/tasks/{{taskId}}` };
    const store = createMemoryStore();
    const job: MediaJob = { connection: { name: 'm', modelId: 'r2v-v1', presetId: 'evalstudio', template, apiKey: 'secret-key' }, purpose: 'video', store };
    const input = { prompt: '参考图中的人物挥手', imageIds: [IMAGE_ID], duration: 5 };
    const signal = AbortSignal.timeout(5000);
    assert.deepEqual(await submitMediaTask(job, input, signal), { status: 'running', taskId: 't1' });
    assert.deepEqual(submitted, { model: 'r2v-v1', prompt: '参考图中的人物挥手', images: ['data:image/png;base64,AQID'], duration: 5 });
    assert.deepEqual(await pollMediaTask(job, 't1', signal), { status: 'running', taskId: 't1' });
    const done = await pollMediaTask(job, 't1', signal);
    assert.equal(done.status, 'succeeded');
    assert.deepEqual([...(store.files.get(done.status === 'succeeded' ? done.mediaId : '')?.bytes ?? [])], [9, 9, 9]);
    const preview = JSON.stringify(await previewMediaRequest(job, input));
    assert.ok(!preview.includes('secret-key') && preview.includes('Bearer ***'));
  } finally { server.close(); }
});

test('sync image generation saves a base64 result directly', async () => {
  const server = createServer(async (request, response) => { await readBody(request); response.end(JSON.stringify({ data: [{ b64: 'BAUG' }] })); });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const template = { ...presetTemplate('custom'), submitUrl: `${base}/images`, resultPath: 'data[0].b64', resultFormat: 'base64' as const };
    const store = createMemoryStore();
    const job: MediaJob = { connection: { name: 'i', modelId: '', presetId: 'custom', template, apiKey: '' }, purpose: 'image', store };
    const result = await submitMediaTask(job, { prompt: '一只猫', imageIds: [] }, AbortSignal.timeout(5000));
    assert.equal(result.status, 'succeeded');
    assert.deepEqual([...(store.files.get(result.status === 'succeeded' ? result.mediaId : '')?.bytes ?? [])], [4, 5, 6]);
  } finally { server.close(); }
});
