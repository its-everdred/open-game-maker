import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { command } from '../src/commands/qa/play-check.js';
import { operatorArtifactUrl } from '../src/qa-artifact-access.js';
import { tempDir } from './helpers.js';

const { acquireSlot, launch } = vi.hoisted(() => ({ acquireSlot: vi.fn(), launch: vi.fn() }));
vi.mock('@ogm/gm-verify', () => ({ acquireSlot, launch, pageExceededMemory: async () => false }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const input = {
  apiPort: '4300',
  token: 'internal',
  game: 'game',
  build: 'build',
  gamesOrigin: 'https://games.example.test',
};

describe('operator artifact access', () => {
  it('retries a down API with 2 s and 5 s backoff, then returns the scoped URL', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        if (++calls === 1) throw new TypeError('fetch failed');
        if (calls === 2) return new Response(null, { status: 502 });
        return Response.json({ url: 'https://games.example.test/d/game/build/scope/' });
      }),
    );
    const waits: number[] = [];
    await expect(operatorArtifactUrl(input, async (ms) => void waits.push(ms))).resolves.toBe(
      'https://games.example.test/d/game/build/scope/',
    );
    expect(waits).toEqual([2_000, 5_000]);
  });

  it('gives up after its retries with the last error', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', fetch);
    const waits: number[] = [];
    await expect(operatorArtifactUrl(input, async (ms) => void waits.push(ms))).rejects.toThrow('HTTP 503');
    expect(waits).toEqual([2_000, 5_000, 15_000]);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('fails a refusal at once: a bad token does not heal by waiting', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', fetch);
    const waits: number[] = [];
    await expect(operatorArtifactUrl(input, async (ms) => void waits.push(ms))).rejects.toThrow('HTTP 401');
    expect(waits).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('qa play-check scoped access', () => {
  it('reports access lost after retries as a host problem (exit 75), not a game failure', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const root = tempDir();
    try {
      const env = join(root, 'env');
      mkdirSync(env);
      writeFileSync(
        join(env, 'api.env'),
        'OGM_APP_ORIGIN=https://app.example.test\nOGM_GAMES_ORIGIN=https://games.example.test\nOGM_API_PORT=4300\nOGM_INTERNAL_TOKEN=internal\n',
      );
      writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=value\n');
      const fetch = vi.fn(async () => {
        throw new TypeError('fetch failed');
      });
      vi.stubGlobal('fetch', fetch);
      const ctx = {
        cwd: root,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: false,
        limit: 10,
        fields: null,
        out() {},
        err() {},
        emit() {},
        blobRoot: null,
        env: { OGM_ENV_DIR: env },
      };
      const run = command.run(ctx, ['game', 'build'], { out: 'out', timeout: 170, stall: 0 });
      await vi.runAllTimersAsync();
      expect(await run).toBe(75);
      expect(fetch).toHaveBeenCalledTimes(4);
      expect(acquireSlot).not.toHaveBeenCalled();
      const report = JSON.parse(readFileSync(join(root, 'out/play-check.json'), 'utf8'));
      expect(report.failures).toEqual([
        'phone: qa play-check: check/host problem: scoped build access unavailable after 4 tries (operator artifact access is unavailable)',
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
