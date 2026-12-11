import { HEXAGRAMS, TRIGRAMS } from '../vendor/iching-classic.ts';
import type { CoinFace, CoinThrow, Hexagram, Line, LineValue } from '../types/iching.ts';

export { HEXAGRAMS, TRIGRAMS };
export const LINE_NAMES = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'] as const;
export const LINE_VALUE_NAMES: Record<LineValue, string> = { 6: '老阴 · 动爻', 7: '少阳', 8: '少阴', 9: '老阳 · 动爻' };

export function castCoinFaces(faces: readonly number[]): CoinThrow {
  if (faces.length !== 3 || faces.some(face => face !== 2 && face !== 3)) throw new Error('每次必须投掷三枚铜钱，正面记3、背面记2。');
  return { faces: [...faces] as [CoinFace, CoinFace, CoinFace], value: faces.reduce((sum, face) => sum + face, 0) as LineValue };
}

export function findHexagram(lines: readonly Line[]): Hexagram {
  const hexagram = HEXAGRAMS.find(item => item.binary === lines.join(''));
  if (lines.length !== 6 || !hexagram) throw new Error('卦象需要六爻，按自下而上顺序记录。');
  return hexagram;
}

export function resolveHexagram(values: readonly number[]) {
  if (values.length !== 6 || values.some(value => ![6, 7, 8, 9].includes(value))) throw new Error('六爻须全部为6、7、8或9。');
  const lines = values.map(value => value % 2 as Line);
  const moving = values.flatMap((value, index) => value === 6 || value === 9 ? [index + 1] : []);
  const changedLines = lines.map((line, index) => moving.includes(index + 1) ? (1 - line) as Line : line);
  return { primary: findHexagram(lines), changed: moving.length ? findHexagram(changedLines) : null, moving };
}

export function buildReadingPrompt(result: import('../types/iching.ts').DivinationResult): string {
  const movingTexts = result.moving.map(line => `${LINE_NAMES[line - 1]}：${result.primary.yaoCi[line - 1]}`).join('\n');
  return `请用中文解读以下按传统规则计算的卦象，区分古籍原文与现代解释，不改动卦象，不声称能确定预测未来。\n所问：${result.question || '未填写，作一般取象参考'}\n方式：${result.method === 'coins' ? '三枚铜钱六次起卦' : '梅花易数时间起卦'}\n本卦：第${result.primary.id}卦 ${result.primary.name}\n卦辞：${result.primary.guaCi}\n动爻：${result.moving.map(line => LINE_NAMES[line - 1]).join('、') || '无'}\n${movingTexts}\n变卦：${result.changed ? `${result.changed.name}；${result.changed.guaCi}` : '无动爻，不另立变卦'}\n请结合所问说明取象、变化及可反思的行动，不编造经典原文。`;
}
