/* node --test skills/gm-performance/tests: the frame-time gate must fail a smooth run with one hitch, because a single
 * 100 ms stall on the first heavy hit is exactly the jank players notice and averages hide. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { percentile, summarize } from '../scripts/frametime.mjs';

const steady = Array.from({ length: 600 }, () => 16.7);

test('a steady 60 fps run passes the 30 fps budget', () => {
  const s = summarize(steady, { budgetMs: 33.3, hitchMs: 50 });
  assert.equal(s.pass, true);
  assert.equal(s.p95, 16.7);
  assert.equal(s.fps, 59.9);
});

test('one hitch fails the run even when p95 is fine', () => {
  const s = summarize([...steady, 120], { budgetMs: 33.3, hitchMs: 50 });
  assert.equal(s.p95, 16.7);
  assert.equal(s.hitches, 1);
  assert.deepEqual(s.worstHitches, [120]);
  assert.equal(s.pass, false);
});

test('a run steadily slower than budget fails on p95 without any hitch', () => {
  const s = summarize(
    Array.from({ length: 300 }, () => 40),
    { budgetMs: 33.3, hitchMs: 50 },
  );
  assert.equal(s.hitches, 0);
  assert.equal(s.overBudget, 100);
  assert.equal(s.pass, false);
});

test('no frames never passes', () => {
  assert.equal(summarize([], { budgetMs: 33.3, hitchMs: 50 }).pass, false);
});

test('percentile uses nearest rank', () => {
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95), 10);
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50), 5);
});
