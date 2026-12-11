import { resolveHexagram, TRIGRAMS } from './iching.ts';
import type { DivinationResult, LineValue } from '../types/iching.ts';

const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const TIME_ZONE = 'Asia/Shanghai';
const YEAR_OFFSET = 4;
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
function remainder(value: number, divisor: number) { return value % divisor || divisor; }

export function getLunarTime(moment: Date) {
  if (!Number.isFinite(moment.getTime())) throw new Error('请选择有效的北京时间。');
  const gregorianYear = new Date(moment.getTime() + BEIJING_OFFSET_MS).getUTCFullYear();
  if (gregorianYear < 1901 || gregorianYear > 2100) throw new Error('时间起卦支持1901至2100年。');
  const parts = new Intl.DateTimeFormat('en-u-ca-chinese', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: TIME_ZONE }).formatToParts(moment);
  const readPart = (name: string) => parts.find(part => (part.type as string) === name)?.value || '';
  const year = Number(readPart('relatedYear')), month = Number.parseInt(readPart('month'), 10), day = Number(readPart('day'));
  if (!year || !month || !day) throw new Error('当前浏览器不支持农历换算，请升级浏览器后使用时间起卦。');
  const hour = Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: TIME_ZONE }).format(moment));
  const yearBranch = ((year - YEAR_OFFSET) % 12 + 12) % 12 + 1;
  const hourBranch = Math.floor(((hour + 1) % 24) / 2) + 1;
  return { year, month, day, leap: readPart('month').includes('bis'), yearBranch, hourBranch };
}

export function buildTimeDivination({ moment, question }: { moment: Date; question: string }): DivinationResult {
  const lunar = getLunarTime(moment);
  const dateSum = lunar.yearBranch + lunar.month + lunar.day, total = dateSum + lunar.hourBranch;
  const upper = remainder(dateSum, 8), lower = remainder(total, 8), moving = remainder(total, 6);
  const lowerTrigram = TRIGRAMS.find(item => item.xiantian === lower)!;
  const upperTrigram = TRIGRAMS.find(item => item.xiantian === upper)!;
  const values = [...lowerTrigram.lines, ...upperTrigram.lines].map((line, index): LineValue => index + 1 === moving ? line ? 9 : 6 : line ? 7 : 8);
  return { method: 'time', question: question.trim(), createdAt: moment.toISOString(), values, ...resolveHexagram(values), evidence: [
    `农历${lunar.year}年${lunar.leap ? '闰' : ''}${lunar.month}月${lunar.day}日；${BRANCHES[lunar.yearBranch - 1]}年取${lunar.yearBranch}，${BRANCHES[lunar.hourBranch - 1]}时取${lunar.hourBranch}。`,
    `上卦：(${lunar.yearBranch} + ${lunar.month} + ${lunar.day}) ÷ 8，余${upper}，为${upperTrigram.name}。`,
    `下卦：(${dateSum} + ${lunar.hourBranch}) ÷ 8，余${lower}，为${lowerTrigram.name}。`,
    `动爻：${total} ÷ 6，余${moving}，第${moving}爻动。整除时余数分别按8或6计算。`,
    '口径：北京时间、农历正月初一换年、午夜0点换日；闰月沿用月序，23点起为子时但不提前换日。不同流派可能采用不同年界与子时换日规则。',
  ] };
}

export function formatBeijingInput(moment: Date): string {
  return new Date(moment.getTime() + BEIJING_OFFSET_MS).toISOString().slice(0, 16);
}
