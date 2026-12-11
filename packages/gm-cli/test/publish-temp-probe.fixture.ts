import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
  const root = tmpdir();
  // Model a worker that takes time to stop after Vitest sends SIGTERM.
  process.on('SIGTERM', () => {});
  while (!existsSync(join(root, 'probe-teardown-started'))) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  mkdirSync(join(timedOutDir, 'late-write'), { recursive: true });
  writeFileSync(join(root, 'probe-late-write'), 'done');
  process.exit(0);
}, 25);

it('removes the timed-out test directory before the worker resumes', () => {
  expect(existsSync(timedOutDir)).toBe(false);
});
