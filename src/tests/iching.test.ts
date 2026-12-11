import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HEXAGRAMS, TRIGRAMS, castCoinFaces, resolveHexagram, buildReadingPrompt } from '../core/iching.ts';
import { buildTimeDivination, getLunarTime, formatBeijingInput } from '../core/time-divination.ts';

test('classic dataset covers all 64 unique hexagrams, their trigram pairs and six line texts', () => {
  assert.equal(HEXAGRAMS.length, 64);
  assert.equal(new Set(HEXAGRAMS.map(item => item.binary)).size, 64);
  for (const [index, hexagram] of HEXAGRAMS.entries()) {
    assert.equal(hexagram.id, index + 1);
    assert.equal(hexagram.yaoCi.length, 6);
    assert.ok(hexagram.guaCi && hexagram.yaoCi.every(Boolean));
    assert.equal(hexagram.lines.join(''), hexagram.binary);
    assert.deepEqual(hexagram.lines, [...TRIGRAMS.find(item => item.xiantian === hexagram.lower)!.lines, ...TRIGRAMS.find(item => item.xiantian === hexagram.upper)!.lines]);
  }
});

test('all eight equally likely three-coin combinations produce 6/7/8/9 in 1/3/3/1 proportions', () => {
  const counts: Record<number, number> = { 6: 0, 7: 0, 8: 0, 9: 0 };
  for (let mask = 0; mask < 8; mask++) counts[castCoinFaces([0, 1, 2].map(bit => mask & (1 << bit) ? 3 : 2)).value]++;
  assert.deepEqual(counts, { 6: 1, 7: 3, 8: 3, 9: 1 });
  assert.throws(() => castCoinFaces([1, 3, 3]));
  assert.throws(() => castCoinFaces([2, 3]));
});

test('bottom-up reference cast produces Wei Ji 64, moving lines 1 and 4, then Sun 41', () => {
  const result = resolveHexagram([6, 7, 8, 9, 8, 7]);
  assert.equal(result.primary.id, 64);
  assert.deepEqual(result.moving, [1, 4]);
  assert.equal(result.changed?.id, 41);
  assert.equal(resolveHexagram([7, 7, 7, 7, 7, 7]).primary.id, 1);
  assert.equal(resolveHexagram([8, 8, 8, 8, 8, 8]).primary.id, 2);
  assert.equal(resolveHexagram([8, 8, 8, 8, 8, 8]).changed, null);
  const allMoving = resolveHexagram([6, 6, 6, 6, 6, 6]);
  assert.equal(allMoving.changed?.id, 1);
  assert.equal(allMoving.moving.length, 6);
  assert.throws(() => resolveHexagram([6, 7]));
  assert.throws(() => resolveHexagram([6, 7, 8, 9, 8, 10]));
});

test('every six-line combination flips exactly its old yin/yang positions', () => {
  for (let encoded = 0; encoded < 4096; encoded++) {
    const values = Array.from({ length: 6 }, (_, index) => 6 + (encoded >> (index * 2) & 3));
    const result = resolveHexagram(values);
    for (let index = 0; index < 6; index++) {
      assert.equal(result.primary.lines[index], values[index] % 2);
      const changed = values[index] === 6 || values[index] === 9;
      assert.equal(result.moving.includes(index + 1), changed);
      assert.equal((result.changed || result.primary).lines[index], changed ? 1 - values[index] % 2 : values[index] % 2);
    }
  }
});

test('Meihua reference Beijing 2026-03-20 14:00 gives lunar 2/2, Li 30 and line 1 changes to Lu 56', () => {
  const moment = new Date('2026-03-20T14:00:00+08:00');
  const result = buildTimeDivination({ moment, question: ' 学习 ' });
  assert.deepEqual(getLunarTime(moment), { year: 2026, month: 2, day: 2, leap: false, yearBranch: 7, hourBranch: 8 });
  assert.equal(result.primary.id, 30);
  assert.deepEqual(result.moving, [1]);
  assert.equal(result.changed?.id, 56);
  assert.equal(result.question, '学习');
  assert.equal(formatBeijingInput(moment), '2026-03-20T14:00');
  assert.equal(buildReadingPrompt(result).includes('第30卦'), true);
  assert.equal(buildReadingPrompt(result).includes('学习'), true);
});

test('time casting uses lunar new year, repeat leap month, and midnight date boundary even in Zi hour', () => {
  const before = getLunarTime(new Date('2026-02-16T23:30:00+08:00'));
  const after = getLunarTime(new Date('2026-02-17T00:00:00+08:00'));
  assert.equal(before.year, 2025); assert.equal(before.hourBranch, 1);
  assert.equal(after.year, 2026); assert.equal(after.month, 1); assert.equal(after.day, 1);
  const leap = getLunarTime(new Date('2025-07-25T12:00:00+08:00'));
  assert.equal(leap.month, 6); assert.equal(leap.leap, true); assert.equal(leap.day, 1);
  const lastHour = getLunarTime(new Date('2026-03-20T23:30:00+08:00'));
  assert.equal(lastHour.day, 2); assert.equal(lastHour.hourBranch, 1);
  assert.throws(() => getLunarTime(new Date('invalid')));
});
