import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import { publishTempDir } from './publish-temp.js';

let failedDir: string;
let skippedDir: string;
let timedOutDir: string;

it('creates a directory and intentionally fails', () => {
  failedDir = publishTempDir('publish-failure-');
  throw new Error('intentional publish cleanup failure');
});

it('removes the failed test directory', () => {
  expect(existsSync(failedDir)).toBe(false);
});

it('creates a directory and intentionally skips', ({ skip }) => {
  skippedDir = publishTempDir('publish-skip-');
  skip();
});

it('removes the skipped test directory', () => {
  expect(existsSync(skippedDir)).toBe(false);
});

it('intentionally times out before a late write', async () => {
  timedOutDir = publishTempDir('publish-timeout-');
  await new Promise((resolve) => setTimeout(resolve, 200));
  mkdirSync(join(timedOutDir, 'late-write'), { recursive: true });
}, 25);

it('allows the timed-out work to recreate its directory before worker shutdown', async () => {
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(existsSync(join(timedOutDir, 'late-write'))).toBe(true);
});
