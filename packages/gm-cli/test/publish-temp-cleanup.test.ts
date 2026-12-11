import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

import { expect, inject, it } from 'vitest';

function runInPrivateTemp(args: string[], timeout: number) {
  const require = createRequire(import.meta.url);
  const vitest = join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs');
  // A private temp root keeps other workers' publish directories out of this check.
  const root = mkdtempSync(join(inject('publishTempRoot'), 'gm-publish-cleanup-check-'));
  try {
    const unrelated = mkdtempSync(join(root, 'publish-test-session-unrelated-'));
    const run = spawnSync(process.execPath, [vitest, 'run', ...args], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      // The nested runner needs the parent test environment as well as its isolated temp root.
      // eslint-disable-next-line no-restricted-properties
      env: { ...process.env, TMPDIR: root, TMP: root, TEMP: root },
      encoding: 'utf8',
      timeout,
    });
    return {
      ...run,
      unrelatedSurvived: existsSync(unrelated),
      lateWriteObserved: existsSync(join(root, 'probe-late-write')),
      interruptReady: existsSync(join(root, 'probe-interrupt-ready')),
      leftovers: readdirSync(root).filter((name) => name.startsWith('publish-') && name !== basename(unrelated)),
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

it('leaves no publish temporary directories after the publish test files run', () => {
  const run = runInPrivateTemp(['test/assets-export.test.ts', 'test/publish-sandbox.test.ts'], 480_000);
  expect(run.error).toBeUndefined();
  expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0);
  expect(run.unrelatedSurvived).toBe(true);
  expect(run.leftovers).toEqual([]);
}, 500_000);

it.skipIf(process.platform === 'win32')(
  'cleans up after a failure, skip, and timed-out test with a late write',
  () => {
    const run = runInPrivateTemp(
      ['--config', 'test/publish-temp-probe.config.ts', 'test/publish-temp-probe.fixture.ts'],
      120_000,
    );
    const output = stripVTControlCharacters(`${run.stdout}\n${run.stderr}`);
    expect(run.error).toBeUndefined();
    expect(run.status, output).toBe(1);
    expect(output).toContain('intentional publish cleanup failure');
    expect(output).toContain('Test timed out');
    expect(output).toMatch(/Tests\s+2 failed \| 3 passed \| 1 skipped/);
    expect(run.unrelatedSurvived).toBe(true);
    expect(run.lateWriteObserved).toBe(true);
    expect(run.leftovers).toEqual([]);
  },
  130_000,
);

it.skipIf(process.platform === 'win32')(
  'cleans up when the nested runner is interrupted',
  () => {
    const run = runInPrivateTemp(
      ['--config', 'test/publish-temp-probe.config.ts', 'test/publish-temp-interrupt.fixture.ts'],
      120_000,
    );
    expect(run.error).toBeUndefined();
    expect(run.status).not.toBe(0);
    expect(run.interruptReady).toBe(true);
    expect(run.unrelatedSurvived).toBe(true);
    expect(run.leftovers).toEqual([]);
  },
  130_000,
);
