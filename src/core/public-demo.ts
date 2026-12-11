export const PUBLIC_DEMO_REJECTION = '公网演示版已关闭真实接入（Dify、模型与聊天接口）。请在本机运行工作台使用真实功能。';

export const SOURCE_REPOSITORY_URL = 'https://github.com/1S3sF/model_eval_console';

/** 公网演示版开关：读取构建时写入的 NEXT_PUBLIC_EVALSTUDIO_PUBLIC_DEMO，值为 "1" 时开启。 */
export function isPublicDemo(flag: string | undefined): boolean {
  return flag === '1';
}
