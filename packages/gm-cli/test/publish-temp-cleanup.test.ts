import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

it('leaves no publish temporary directories after the publish test files run', () => {
  const require = createRequire(import.meta.url);
  const vitest = join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs');
  // A private temp root keeps other workers' publish directories out of this check.
  const root = mkdtempSync(join(tmpdir(), 'gm-publish-cleanup-check-'));
  try {
    const run = spawnSync(
      process.execPath,
      [vitest, 'run', 'test/assets-export.test.ts', 'test/publish-sandbox.test.ts'],
      {
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        // The nested runner needs the parent test environment as well as its isolated temp root.
        // eslint-disable-next-line no-restricted-properties
        env: { ...process.env, TMPDIR: root, TMP: root, TEMP: root },
        encoding: 'utf8',
        timeout: 480_000,
      },
    );
    expect(run.error).toBeUndefined();
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0);
    expect(readdirSync(root).filter((name) => name.startsWith('publish-'))).toEqual([]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 500_000);
