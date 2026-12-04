import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { command } from '../src/commands/qa/health-check.js';
import type { GmContext } from '../src/command.js';
import {
  expectedHealthHttpError,
  healthCaptureFrame,
  healthFrameReady,
  healthMenuError,
  healthAssetFailure,
  healthResource,
  healthRoleMatches,
  redactHealthText,
} from '../src/qa-health-check.js';

describe('health check diagnostics', () => {
  it('classifies capture failures without retaining sensitive exception text', async () => {
    const image = Buffer.from('frame');
    expect(await healthCaptureFrame(async () => image)).toEqual({ image, error: null });
    const timeout = Object.assign(new Error('private grant or URL'), { name: 'TimeoutError' });
    expect(
      await healthCaptureFrame(async () => {
        throw timeout;
      }),
    ).toEqual({ error: 'timeout' });
    expect(
      await healthCaptureFrame(async () => {
        throw new Error('private grant or URL');
      }),
    ).toEqual({ error: 'other' });
  });
  it('distinguishes a blocked menu from browser closure and the overall deadline', () => {
    const timeout = Object.assign(new Error('locator.tap: Timeout 5000ms exceeded.'), { name: 'TimeoutError' });
    const closed = new Error('locator.tap: Target page, context or browser has been closed');
    expect(healthMenuError(timeout, false)).toEqual(new Error('the host menu button is covered or not actionable'));
    expect(healthMenuError(timeout, true)).toBe(timeout);
    expect(healthMenuError(closed, false)).toBe(closed);
  });
  it('requires a ready bridge, dismissed loading layer and nonblank game frame', () => {
    const trace = [
      { dir: 'in', t: 'ready' },
      { dir: 'in', t: 'load.done' },
    ];
    expect(healthFrameReady(trace, 12, 4, true)).toBe(false);
    expect(healthFrameReady(trace, 12, 4, false)).toBe(true);
    expect(healthFrameReady(trace, 0, 4, false)).toBe(false);
    expect(healthFrameReady(trace, Number.NaN, 4, false)).toBe(false);
    expect(
      healthFrameReady(
        [
          { dir: 'in', t: 'ready' },
          { dir: 'in', t: 'load.frame' },
        ],
        12,
        4,
        false,
      ),
    ).toBe(true);
    expect(healthFrameReady([{ dir: 'in', t: 'load.done' }], 12, 4, false)).toBe(false);
    expect(healthFrameReady([{ dir: 'in', t: 'ready' }], 12, 4, false)).toBe(false);
  });
  it('only tolerates the owner-only jobs feed for player and family sessions', () => {
    const app = 'https://app.example.test';
    expect(expectedHealthHttpError('owner', 'POST', `${app}/api/v1/games/g1/play`, app, 403, 'g1', false, 'qa')).toBe(
      true,
    );
    expect(
      expectedHealthHttpError('owner', 'POST', `${app}/api/v1/games/g1/play`, app, 403, 'g1', false, 'owner'),
    ).toBe(false);
    expect(expectedHealthHttpError('owner', 'GET', `${app}/api/v1/me/executor/thread`, app, 403, 'g1', false)).toBe(
      true,
    );
    expect(expectedHealthHttpError('owner', 'GET', `${app}/api/v1/jobs`, app, 403, 'g1', false)).toBe(false);
    expect(expectedHealthHttpError('player', 'GET', `${app}/api/v1/jobs?state=active`, app, 403, 'g1', false)).toBe(
      true,
    );
    expect(expectedHealthHttpError('family', 'GET', `${app}/api/v1/jobs`, app, 403, 'g1', false)).toBe(true);
    expect(expectedHealthHttpError('player', 'GET', `${app}/api/v1/games/g1/commands`, app, 403, 'g1', false)).toBe(
      true,
    );
    expect(expectedHealthHttpError('player', 'GET', `${app}/api/v1/games/g2/commands`, app, 403, 'g1', false)).toBe(
      false,
    );
    expect(expectedHealthHttpError('family', 'GET', `${app}/api/v1/me/core-commands`, app, 403, 'g1', false)).toBe(
      true,
    );
    expect(expectedHealthHttpError('family', 'GET', `${app}/api/v1/me/executor/thread`, app, 403, 'g1', false)).toBe(
      true,
    );
    expect(expectedHealthHttpError('player', 'GET', `${app}/api/v1/games/g1/published`, app, 404, 'g1', false)).toBe(
      true,
    );
    expect(expectedHealthHttpError('player', 'GET', `${app}/api/v1/games/g1/published`, app, 404, 'g1', true)).toBe(
      false,
    );
    expect(expectedHealthHttpError('owner', 'GET', `${app}/api/v1/jobs`, app, 403, 'g1', false)).toBe(false);
    expect(expectedHealthHttpError('player', 'POST', `${app}/api/v1/jobs`, app, 403, 'g1', false)).toBe(false);
    expect(expectedHealthHttpError('player', 'GET', `${app}/api/v1/games`, app, 403, 'g1', false)).toBe(false);
    expect(
      expectedHealthHttpError('player', 'GET', `https://other.example.test/api/v1/jobs`, app, 403, 'g1', false),
    ).toBe(false);
  });
  it('returns structured failures using the global JSON and fields options', async () => {
    const root = mkdtempSync(join(tmpdir(), 'health-json-'));
    const out: string[] = [];
    try {
      const ctx = {
        cwd: root,
        env: { OGM_ENV_DIR: root },
        json: true,
        fields: ['verdict', 'failures'],
        out: (value: string) => out.push(value),
      } as GmContext;
      const code = await command.run(ctx, ['g1', 'b1'], { role: 'owner', device: 'iphone', out: 'out' });
      expect(code).not.toBe(0);
      expect(JSON.parse(out[0]!)).toEqual({ verdict: 'fail', failures: ['app or games origin is missing'] });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  it('redacts grants even in relative paths from untrusted console messages', () => {
    expect(redactHealthText('failure /d/game/build/bearer-token/file')).toBe('failure /d/game/build/<redacted>/file');
  });
  it('requires each session to actually have the requested relationship to the game', () => {
    const game = { ownerId: 'owner', familyId: 'family' };
    const owner = { user: { id: 'owner' }, capability: 'creator', family: { id: 'family' } };
    const player = { user: { id: 'player' }, capability: 'player', family: { id: 'family' } };
    expect(healthRoleMatches('owner', owner, game)).toBe(true);
    expect(healthRoleMatches('owner', { user: { id: 'qa' }, platformRole: 'qa' }, game)).toBe(true);
    expect(healthRoleMatches('owner', { user: { id: 'qa' }, platformRole: 'none' }, game)).toBe(false);
    expect(healthRoleMatches('owner', { platformRole: 'qa' }, game)).toBe(false);
    expect(healthRoleMatches('player', { ...player, platformRole: 'qa' }, game)).toBe(false);
    expect(healthRoleMatches('family', { ...player, platformRole: 'qa' }, game)).toBe(false);
    expect(healthRoleMatches('player', player, game)).toBe(true);
    expect(healthRoleMatches('family', player, game)).toBe(true);
    expect(healthRoleMatches('owner', player, game)).toBe(false);
    expect(healthRoleMatches('family', owner, game)).toBe(false);
    expect(healthRoleMatches('player', owner, game)).toBe(false);
    expect(healthRoleMatches('owner', {}, game)).toBe(false);
  });
  it('reports missing and forbidden game assets without leaking grants or query strings', () => {
    expect(
      healthAssetFailure('https://games.example/d/g_1/b_1/secret/script.js?token=secret', 'https://games.example', 403),
    ).toBe('game asset HTTP 403: https://games.example/d/g_1/b_1/<redacted>/script.js');
    expect(healthAssetFailure('https://games.example/g/a/b/main.js', 'https://games.example', 404)).toContain(
      'HTTP 404',
    );
    expect(healthAssetFailure('https://other.example/missing', 'https://games.example', 404)).toBeUndefined();
    expect(healthAssetFailure('https://games.example/ok', 'https://games.example', 200)).toBeUndefined();
    expect(healthResource('invalid')).toBe('<invalid URL>');
    expect(healthResource('https://app.example.test/api/v1/invites/secret?key=secret')).toBe(
      'https://app.example.test/api/v1/invites/<redacted>',
    );
  });
});
