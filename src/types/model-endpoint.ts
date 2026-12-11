import type { ModelConnection } from './workbench.ts';

/** target：被测模型（方舟部署端点）；judge：裁判打分模型；writer：报告撰写模型。 */
export type ModelPurpose = 'target' | 'judge' | 'writer';
export const MODEL_PURPOSES: readonly ModelPurpose[] = ['target', 'judge', 'writer'];

/** 返回浏览器的公开信息，不含密钥。 */
export interface ModelEndpointInfo extends ModelConnection { configured: boolean }
