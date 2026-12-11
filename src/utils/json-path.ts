import { isRecord } from './guards.ts';

const SEGMENT = /[^.[\]]+|\[(\d+)\]/g;

/**
 * 按路径读取 JSON 值：支持 a.b、a[0].b 与通配段 *（取对象或数组的第一个值）。
 * 空路径返回原值；路径不存在返回 undefined。
 */
export function readJsonPath(value: unknown, path: string): unknown {
  let current = value;
  for (const match of path.trim().matchAll(SEGMENT)) {
    const key = match[1] ?? match[0];
    if (key === '*') current = Array.isArray(current) ? current[0] : isRecord(current) ? Object.values(current)[0] : undefined;
    else if (Array.isArray(current) && /^\d+$/.test(key)) current = current[Number(key)];
    else current = isRecord(current) ? current[key] : undefined;
    if (current === undefined) return undefined;
  }
  return current;
}
