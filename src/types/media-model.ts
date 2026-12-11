/** video：R2V 视频生成模型（训练集生成与评测共用）；image：参考图生成模型。 */
export type MediaModelPurpose = 'video' | 'image';
export const MEDIA_MODEL_PURPOSES: readonly MediaModelPurpose[] = ['video', 'image'];

/** 参考图发给模型的方式：data_url 为 data:image/...;base64,...，base64 为纯编码，url 需公网链接。 */
export type ImageTransport = 'data_url' | 'base64' | 'url';
/** 结果字段的内容：url 为可下载链接，base64 为编码后的文件内容。 */
export type ResultFormat = 'url' | 'base64';

/**
 * 通用接入模板。占位符：{{apiKey}} {{model}} {{prompt}} {{images}} {{image_1}}… {{duration}} {{ratio}} {{taskId}} {{result}}。
 * taskIdPath 为空表示同步接口，结果直接从提交响应读取。
 */
export interface MediaModelTemplate {
  submitUrl: string;
  headers: string;
  body: string;
  imageItem: string;
  imageTransport: ImageTransport;
  taskIdPath: string;
  pollUrl: string;
  pollIntervalSeconds: number;
  statusPath: string;
  successValues: string;
  failureValues: string;
  errorPath: string;
  resultPath: string;
  resultFormat: ResultFormat;
  resultUrlTemplate: string;
  downloadWithHeaders: boolean;
}

export interface MediaModelConnection {
  name: string;
  modelId: string;
  presetId: string;
  template: MediaModelTemplate;
}

/** 返回浏览器的公开信息，不含密钥。 */
export interface MediaModelInfo extends MediaModelConnection { configured: boolean; hasApiKey: boolean }

export interface MediaGenerationInput {
  prompt: string;
  imageIds: string[];
  duration?: number;
  ratio?: string;
}

export type MediaTaskState =
  | { status: 'running'; taskId: string }
  | { status: 'succeeded'; mediaId: string; mediaType: string }
  | { status: 'failed'; error: string };
