import type { MediaModelPurpose, MediaModelTemplate } from '../types/media-model.ts';

export interface MediaModelPreset {
  id: string;
  label: string;
  purposes: readonly MediaModelPurpose[];
  note: string;
  modelPlaceholder: string;
  template: MediaModelTemplate;
}

const BEARER_HEADERS = '{"Authorization":"Bearer {{apiKey}}","Content-Type":"application/json"}';

const BLANK: MediaModelTemplate = {
  submitUrl: '', headers: BEARER_HEADERS, body: '{"model":"{{model}}","prompt":"{{prompt}}","images":"{{images}}"}', imageItem: '"{{image}}"',
  imageTransport: 'data_url', taskIdPath: '', pollUrl: '', pollIntervalSeconds: 10, statusPath: '', successValues: '', failureValues: '',
  errorPath: '', resultPath: '', resultFormat: 'url', resultUrlTemplate: '', downloadWithHeaders: false,
};

const ARK_TASKS = 'https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks';
const STANDARD_BASE = 'http://127.0.0.1:8000';
const GATEWAY_BASE = 'http://127.0.0.1:4000/v1/videos';

/** 预设只是起点：字段名随模型版本变化，使用前应对照该模型的官方文档核对。 */
export const MEDIA_MODEL_PRESETS: readonly MediaModelPreset[] = [
  { id: 'evalstudio', label: 'EvalStudio 标准协议（自建后端）', purposes: ['video', 'image'], modelPlaceholder: '可留空',
    note: '自建后端按 docs/media_model_protocol.md 实现两个接口即可接入，视频和图片通用。',
    template: { ...BLANK, submitUrl: `${STANDARD_BASE}/generate`, headers: '{"Authorization":"Bearer {{apiKey}}"}',
      body: '{"model":"{{model}}","prompt":"{{prompt}}","images":"{{images}}","duration":"{{duration}}","ratio":"{{ratio}}"}',
      taskIdPath: 'task_id', pollUrl: `${STANDARD_BASE}/tasks/{{taskId}}`, statusPath: 'status', successValues: 'succeeded',
      failureValues: 'failed', errorPath: 'error', resultPath: 'result_url' } },
  { id: 'ark-seedance', label: '火山方舟 · Seedance 参考图生视频', purposes: ['video'], modelPlaceholder: '模型 ID 或接入点 ID',
    note: '异步任务：提交后按任务 ID 查询，视频链接约 24 小时失效，完成后会立即下载到本机。',
    template: { ...BLANK, submitUrl: ARK_TASKS, body: '{"model":"{{model}}","content":[{"type":"text","text":"{{prompt}}"},"{{...images}}"]}',
      imageItem: '{"type":"image_url","image_url":{"url":"{{image}}"},"role":"reference_image"}', taskIdPath: 'id',
      pollUrl: `${ARK_TASKS}/{{taskId}}`, statusPath: 'status', successValues: 'succeeded', failureValues: 'failed,cancelled,expired',
      errorPath: 'error.message', resultPath: 'content.video_url' } },
  { id: 'ark-seedream', label: '火山方舟 · Seedream 图片生成', purposes: ['image'], modelPlaceholder: '模型 ID 或接入点 ID',
    note: '同步接口：一次请求直接返回图片链接；有参考图时一并传入。',
    template: { ...BLANK, submitUrl: 'https://ark.cn-beijing.volces.com/api/v3/images/generations',
      body: '{"model":"{{model}}","prompt":"{{prompt}}","image":"{{images}}","response_format":"url"}', resultPath: 'data[0].url' } },
  { id: 'openai-videos', label: 'OpenAI 兼容 /v1/videos（LiteLLM、OpenRouter 等网关）', purposes: ['video'], modelPlaceholder: '网关中的模型名',
    note: '适合通过聚合网关接入海外视频模型；只传第一张参考图。地址改成你的网关。',
    template: { ...BLANK, submitUrl: GATEWAY_BASE, body: '{"model":"{{model}}","prompt":"{{prompt}}","input_reference":{"image_url":"{{image_1}}"}}',
      taskIdPath: 'id', pollUrl: `${GATEWAY_BASE}/{{taskId}}`, statusPath: 'status', successValues: 'completed', failureValues: 'failed',
      errorPath: 'error.message', resultUrlTemplate: `${GATEWAY_BASE}/{{taskId}}/content`, downloadWithHeaders: true } },
  { id: 'custom', label: '自定义', purposes: ['video', 'image'], modelPlaceholder: '按接口要求填写',
    note: '从空白模板开始，按目标接口文档填写提交、查询和结果字段。', template: BLANK },
];

export function findMediaPreset(id: string): MediaModelPreset | undefined {
  return MEDIA_MODEL_PRESETS.find(preset => preset.id === id);
}

export function listPresetsFor(purpose: MediaModelPurpose): MediaModelPreset[] {
  return MEDIA_MODEL_PRESETS.filter(preset => preset.purposes.includes(purpose));
}
