import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPublicDemo } from '../core/public-demo.ts';

test('public demo mode is on only when the flag is exactly "1"', () => {
  assert.equal(isPublicDemo('1'), true);
  for (const value of [undefined, '', '0', 'true', ' 1']) assert.equal(isPublicDemo(value), false);
});
