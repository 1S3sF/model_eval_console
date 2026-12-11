/** 解析模型返回的 JSON 文本，容忍外层 Markdown 代码围栏。 */
export function parseJsonText(text: string): unknown {
  return JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
}
