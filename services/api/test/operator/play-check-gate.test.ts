import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

import { schema } from '@ogm/db';
import { describe, expect, it } from 'vitest';

import operatorRoutes, { prefix as operatorPrefix } from '../../src/operator/routes.js';
import { builtFiles, ids, SHA, world } from '../builds/fixtures.js';
import { INTERNAL_TOKEN } from '../helpers.js';

const archiveOf = (dir: string) => execFileSync('tar', ['--format=ustar', '-czf', '-', '-C', dir, '.']);
const headers = { 'x-ogm-internal': INTERNAL_TOKEN, 'content-type': 'application/json' };

async function published() {
  const fixture = world();
  fixture.app.route(operatorPrefix, operatorRoutes);
  const { app } = fixture;
  const body = archiveOf(builtFiles());
  const record = await app.request(`${operatorPrefix}/games/castle-game/publish-checks`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      gitSha: SHA,
      artifactSha256: createHash('sha256').update(body).digest('hex'),
      surface: 'game',
      sizes: [],
      checks: [
        { name: 'pnpm run build', result: 'passed' },
        { name: 'pnpm run test', result: 'passed' },
      ],
    }),
  });
  const { id } = (await record.json()) as { id: string };
  const build = await app.request(`${operatorPrefix}/games/castle-game/builds`, {
    method: 'POST',
    headers: { ...headers, 'x-gm-sha': SHA, 'x-gm-check-id': id, 'content-type': 'application/gzip' },
    body,
  });
  const { buildId } = (await build.json()) as { buildId: string };
  return { ...fixture, buildId };
}

const portrait = { profile: 'phone', width: 390, height: 844, deviceScaleFactor: 1, browser: 'webkit' };
const landscape = { ...portrait, profile: 'phone-landscape', width: 844, height: 390 };
const touch = { isMobile: true, hasTouch: true };

function playCheck(buildId: string, verdict: 'pass' | 'fail' | 'inconclusive-host', portraitVerdict = verdict) {
  return {
    verdict,
    build: { gameId: ids.game, buildId, corePin: '0.42.0' },
    checks: [
      {
        verdict: portraitVerdict,
        device: { ...portrait, ...touch },
        path: ['open the game', 'tap Play', 'tap Endless', 'stick right'],
        ...(portraitVerdict === 'fail'
          ? { game: { step: 'tap Endless', reason: 'could not tap "Endless"', stills: ['play.png'] } }
          : {}),
        ...(portraitVerdict === 'inconclusive-host'
          ? {
              host: {
                reason: 'inconclusive: renderer starved (software compositing)',
                loadAverage: 14,
                cpus: 8,
                frameCount: 2,
                renderer: null,
              },
            }
          : {}),
      },
      { verdict, device: { ...landscape, ...touch }, path: ['open the game', 'tap Play', 'tap Endless'] },
    ],
  };
}

function submission(buildId: string) {
  return {
    id: 'd9428888-122b-4b0e-b1c8-9f7900000101',
    track: 'prototype-publish',
    phase: 'build',
    category: 'gameplay',
    ticket: 'publish',
    sha: SHA,
    media: [{ kind: 'build', ref: buildId }],
    question: 'Try the published build',
    works: ['Walk around'],
    limitations: [],
    decisionIds: [],
    clipStatus: 'unchecked',
  };
}

describe('game review rounds wait for a passing phone play (#2150)', () => {
  it('holds a round with no gameplay check and posts it, naming build, device and path, once a phone play passes', async () => {
    const { app, deps, buildId } = await published();
    const post = await app.request(`${operatorPrefix}/games/castle-game/prototype-reviews`, {
      method: 'POST',
      headers,
      body: JSON.stringify(submission(buildId)),
    });
    expect(post.status).toBe(202);
    expect(await post.json()).toEqual({ state: 'waiting', reason: expect.stringContaining('no gameplay check yet') });
    expect(deps.db.select().from(schema.reviewRounds).all()).toHaveLength(0);
    const status = await app.request(`${operatorPrefix}/games/castle-game/builds/${buildId}/prototype-review`, {
      headers,
    });
    expect(await status.json()).toEqual({ recorded: false, waiting: expect.stringContaining(buildId) });

    const record = (body: unknown) =>
      app.request(`${operatorPrefix}/games/castle-game/builds/${buildId}/play-checks`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    /* Neither a pass nor a failure: the host could not run it. */
    const inconclusive = await record(playCheck(buildId, 'inconclusive-host'));
    expect(inconclusive.status).toBe(202);
    expect(await inconclusive.json()).toEqual({ verdict: 'inconclusive-host', counted: false });
    expect(deps.db.select().from(schema.reviewRounds).all()).toHaveLength(0);

    const passed = await record(playCheck(buildId, 'pass'));
    expect(passed.status).toBe(201);
    expect(await passed.json()).toMatchObject({ verdict: 'pass', counted: true, review: { state: 'posted' } });
    const rounds = deps.db.select().from(schema.reviewRounds).all();
    expect(rounds).toHaveLength(1);
    expect(JSON.parse(rounds[0]!.works)).toEqual([
      `Phone check passed: build ${buildId} (core 0.42.0), iPhone-size WebKit 390×844 touch, open the game › tap Play › tap Endless › stick right`,
      'Walk around',
    ]);
    expect(deps.db.select().from(schema.builds).get()).toMatchObject({ prototypeReviewState: 'posted' });
  });

  it('refuses to post a round whose latest play failed, even after a later inconclusive run', async () => {
    const { app, deps, buildId } = await published();
    const record = (body: unknown) =>
      app.request(`${operatorPrefix}/games/castle-game/builds/${buildId}/play-checks`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
    await record(playCheck(buildId, 'pass'));
    await record(playCheck(buildId, 'fail'));
    await record(playCheck(buildId, 'inconclusive-host'));
    const post = await app.request(`${operatorPrefix}/games/castle-game/prototype-reviews`, {
      method: 'POST',
      headers,
      body: JSON.stringify(submission(buildId)),
    });
    expect(post.status).toBe(202);
    expect(await post.json()).toEqual({
      state: 'waiting',
      reason: expect.stringContaining('failed its gameplay check at tap Endless'),
    });
    expect(deps.db.select().from(schema.reviewRounds).all()).toHaveLength(0);
  });

  it('needs the phone portrait play to pass, not only another viewport', async () => {
    const { app, deps, buildId } = await published();
    const onlyLandscape = { ...playCheck(buildId, 'pass'), checks: [playCheck(buildId, 'pass').checks[1]] };
    await app.request(`${operatorPrefix}/games/castle-game/builds/${buildId}/play-checks`, {
      method: 'POST',
      headers,
      body: JSON.stringify(onlyLandscape),
    });
    const post = await app.request(`${operatorPrefix}/games/castle-game/prototype-reviews`, {
      method: 'POST',
      headers,
      body: JSON.stringify(submission(buildId)),
    });
    expect(post.status).toBe(202);
    expect(deps.db.select().from(schema.reviewRounds).all()).toHaveLength(0);
  });

  it('refuses a record for another build and requires the internal credential', async () => {
    const { app, buildId } = await published();
    const path = `${operatorPrefix}/games/castle-game/builds/${buildId}/play-checks`;
    expect((await app.request(path, { method: 'POST', body: '{}' })).status).toBe(401);
    const other = await app.request(path, {
      method: 'POST',
      headers,
      body: JSON.stringify(playCheck('build_other', 'pass')),
    });
    expect(other.status).toBe(400);
  });
});
