import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { tempDir } from './helpers.js';

/**
 * Timing check on the real shared library (#1771): set OGM_TEST_REAL_LIBRARY to its path, e.g.
 * `OGM_TEST_REAL_LIBRARY=~/…/assets-local pnpm --filter @ogm/gm-cli exec vitest run test/catalog-latency.test.ts`.
 * The first search may rebuild the persisted snapshot; every timed call after it must finish within 10 s.
 */
const LIBRARY = process.env.OGM_TEST_REAL_LIBRARY;
const CLI = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const REPO = fileURLToPath(new URL('../../..', import.meta.url));
const LIMIT_MS = 10_000;

function timed(args: string[], cwd: string): { ms: number; status: number | null; stderr: string } {
  const started = performance.now();
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    env: { ...process.env, OGM_ASSETS_ROOT: LIBRARY },
    encoding: 'utf8',
    timeout: 120_000,
  });
  return { ms: performance.now() - started, status: result.status, stderr: result.stderr };
}

describe.skipIf(!LIBRARY)('real library latency', () => {
  it('answers assets search, work search and energy within 10 s each', () => {
    const cwd = tempDir('gm-latency-');
    mkdirSync(join(cwd, '.gm', 'context'), { recursive: true });
    writeFileSync(join(cwd, '.gm', 'context', 'bundle.json'), '{}');
    timed(['assets', 'search', '2d', 'pixel'], cwd); // warm-up: may rebuild a stale snapshot once
    for (const args of [
      ['assets', 'search', '2d', 'pixel'],
      ['assets', 'search', 'orc'],
      ['assets', 'search', '--kind', 'music'],
      ['work', 'search', 'pixel dungeon'],
      ['energy'],
    ]) {
      const { ms, status, stderr } = timed(args, args[0] === 'work' ? REPO : cwd);
      expect(ms, `gm ${args.join(' ')} took ${Math.round(ms)} ms`).toBeLessThan(LIMIT_MS);
      // work search needs GitHub and energy a job bundle; their timing still bounds CLI start-up and the asset step.
      if (args[0] === 'assets') expect(status, stderr).toBe(0);
    }
  }, 600_000);
});
