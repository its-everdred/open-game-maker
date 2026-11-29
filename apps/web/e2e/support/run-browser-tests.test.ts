import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

it('reports quarantined failures without hiding blocking browser failures', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ogm-browser-quarantine-'));
  dirs.push(dir);
  const calls = join(dir, 'calls');
  const summary = join(dir, 'summary');
  writeFileSync(
    join(dir, 'pnpm'),
    '#!/bin/sh\nprintf "%s\\n" "$*" >> "$TEST_CALLS"\ncase "$*" in *--grep-invert*) exit "$BLOCKING_STATUS";; *) exit 1;; esac\n',
    { mode: 0o755 },
  );
  // The subprocess inherits the test runner environment and replaces only the fake executable path.
  // eslint-disable-next-line no-restricted-properties
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, TEST_CALLS: calls, GITHUB_STEP_SUMMARY: summary };
  const runner = join(process.cwd(), 'e2e/support/run-browser-tests.mjs');
  execFileSync(process.execPath, [runner], { env: { ...env, BLOCKING_STATUS: '0' } });
  expect(readFileSync(summary, 'utf8')).toContain('failed (exit 1)');
  expect(readFileSync(calls, 'utf8')).toContain('--grep-invert');
  expect(readFileSync(calls, 'utf8')).toContain('--grep ');
  const selector = readFileSync(calls, 'utf8').split('--grep ')[1]!.trim();
  expect(readFileSync(calls, 'utf8').split('--grep-invert ')[1]!.split('\n')[0]).toBe(selector);
  const listing = execFileSync('pnpm', ['exec', 'playwright', 'test', '--list', '--grep', selector], {
    encoding: 'utf8',
  });
  expect(listing).toMatch(
    /\[desktop\] › games\.spec\.ts:\d+:\d+ › browses three real game tiles with the keyboard @quarantine/,
  );
  expect(listing).toMatch(
    /\[phone\] › build-chat\.spec\.ts:\d+:\d+ › build composer keeps voice controls at the right through dictation and live voice @quarantine/,
  );
  expect(listing).toContain('Total: 2 tests in 2 files');
  const failure = spawnSync(process.execPath, [runner], { env: { ...env, BLOCKING_STATUS: '3' } });
  expect(failure.status).toBe(3);
}, 120_000);
