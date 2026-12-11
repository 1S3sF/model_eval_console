import { isRecord } from '../utils/guards.ts';

/** 模板取值：字符串、数字、数组；undefined 表示未提供，整值占位符所在的字段会被省略。 */
export type TemplateValues = Readonly<Record<string, unknown>>;

const WHOLE_PLACEHOLDER = /^\{\{\s*(\.\.\.)?([A-Za-z_]\w*)\s*\}\}$/;
const INLINE_PLACEHOLDER = /\{\{\s*([A-Za-z_]\w*)\s*\}\}/g;
const OMIT = Symbol('omit');

/** 字符串内插值：{{name}} 替换为文本，缺失值替换为空串。 */
export function renderText(template: string, values: TemplateValues): string {
  return template.replace(INLINE_PLACEHOLDER, (_match, name: string) => {
    const value = values[name];
    if (value === undefined || value === null) return '';
    if (typeof value === 'object') throw new Error(`占位符 {{${name}}} 是列表，只能单独作为整个值使用。`);
    return String(value);
  });
}

function renderString(text: string, values: TemplateValues): unknown {
  const whole = WHOLE_PLACEHOLDER.exec(text);
  if (!whole) return renderText(text, values);
  if (whole[1]) throw new Error(`{{...${whole[2]}}} 只能写在数组里。`);
  return values[whole[2]] === undefined ? OMIT : values[whole[2]];
}

function renderArray(items: unknown[], values: TemplateValues): unknown[] {
  return items.flatMap(item => {
    const spread = typeof item === 'string' ? WHOLE_PLACEHOLDER.exec(item) : null;
    if (spread?.[1]) {
      const value = values[spread[2]];
      return value === undefined ? [] : Array.isArray(value) ? value : [value];
    }
    const rendered = renderNode(item, values);
    return rendered === OMIT ? [] : [rendered];
  });
}

function renderNode(node: unknown, values: TemplateValues): unknown {
  if (typeof node === 'string') return renderString(node, values);
  if (Array.isArray(node)) return renderArray(node, values);
  if (!isRecord(node)) return node;
  const entries = Object.entries(node).map(([key, child]) => [key, renderNode(child, values)] as const);
  return Object.fromEntries(entries.filter(([, child]) => child !== OMIT));
}

/**
 * 渲染 JSON 模板：先解析再逐个替换字符串节点，取值始终按 JSON 编码，不会被拼接破坏结构。
 * "{{name}}" 整值替换（可为数组或数字），"{{...name}}" 在数组中展开，其余为字符串内插值。
 */
export function renderJsonTemplate(template: string, values: TemplateValues, label = '模板'): unknown {
  let parsed: unknown;
  try { parsed = JSON.parse(template); } catch { throw new Error(`${label}不是有效的 JSON。`); }
  const rendered = renderNode(parsed, values);
  return rendered === OMIT ? undefined : rendered;
}

/** 按单张图片模板生成图片列表，模板内可用 {{image}} 与 {{index}}（从 1 开始）。 */
export function renderImageItems(imageItem: string, images: readonly string[]): unknown[] {
  return images.map((image, index) => renderJsonTemplate(imageItem, { image, index: index + 1 }, '单张图片模板'));
}
