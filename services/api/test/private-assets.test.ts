import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { asUser, makeApp } from './helpers.js';
import { ids, insertBuild, publish, setup } from './release-fixtures.js';

/*
 * #2141: Blobs is a private family game (Kevin, 2026-10-30: "only playable by myself and my family"), so its builds
 * may hold a sprite whose pack forbids redistribution. Nothing holding one may reach a listed game's players.
 */
const SNIVEL = 't1:pixel-frog-enemy-pack/snivel@1.0';

function writeLock(dir: string, redistribution: 'free' | 'none' = 'none'): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'assets.lock.json'),
    JSON.stringify({
      version: 1,
      family: 'any',
      pov: 'side',
      audience: 'private',
      assets: [{ id: SNIVEL, rights: { uses: ['in-game'], audience: 'private', redistribution, attribution: null } }],
    }),
  );
}

const artifact = (deps: ReturnType<typeof setup>['deps']) => join(deps.config.gamesRoot, ids.game, ids.build);
const setVisibility = (deps: ReturnType<typeof setup>['deps'], visibility: 'listed' | 'private') =>
  deps.db.update(schema.games).set({ visibility }).where(eq(schema.games.id, ids.game)).run();

async function list(app: Awaited<ReturnType<typeof makeApp>>['app']) {
  return app.request(`/api/v1/games/${ids.game}`, {
    method: 'PATCH',
    headers: { ...asUser(ids.user), 'content-type': 'application/json' },
    body: JSON.stringify({ visibility: 'listed' }),
  });
}

describe('assets whose pack forbids redistribution', () => {
  it('publish a private game, but never a listed one, naming the asset', async () => {
    const { deps, source, commit } = setup();
    insertBuild(deps, source);
    writeLock(artifact(deps));
    setVisibility(deps, 'listed');
    const { app } = await makeApp(deps);

    const refused = await publish(app);
    expect(refused.status).toBe(422);
    expect(JSON.stringify(await refused.json())).toContain(SNIVEL);
    expect(commit).not.toHaveBeenCalled();

    setVisibility(deps, 'private');
    expect((await publish(app)).status).toBe(201);
  });

  it('cannot roll a listed game back to a release that holds one', async () => {
    const { deps, source } = setup();
    insertBuild(deps, source);
    writeLock(artifact(deps));
    const { app } = await makeApp(deps);
    const first = (await (await publish(app)).json()) as { id: string };
    setVisibility(deps, 'listed');

    const response = await app.request(`/api/v1/games/${ids.game}/rollback`, {
      method: 'POST',
      headers: { ...asUser(ids.user), 'content-type': 'application/json' },
      body: JSON.stringify({ releaseId: first.id }),
    });
    expect(response.status).toBe(422);
    expect(JSON.stringify(await response.json())).toContain(SNIVEL);
    expect(deps.db.select().from(schema.releases).all()).toHaveLength(1);
  });

  it("keep a game unlisted while its live release holds one, though the source's lock is clean", async () => {
    const { deps, source } = setup();
    insertBuild(deps, source);
    writeLock(artifact(deps));
    const { app } = await makeApp(deps);
    expect((await publish(app)).status).toBe(201);

    const refused = await list(app);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ error: 'private_assets_locked', details: { assets: [SNIVEL] } });
  });

  it("keep a game unlisted while its source lock on a shared repository's daemon holds one", async () => {
    const { deps } = setup();
    /* Open-Games builds every game from one daemon registered under another slug; this game has no daemon row. */
    deps.db
      .update(schema.games)
      .set({ githubOwner: 'its-everdred', githubRepo: 'Open-Games' })
      .where(eq(schema.games.id, ids.game))
      .run();
    const checkout = mkdtempSync(join(tmpdir(), 'ogm-shared-'));
    deps.db
      .insert(schema.gameDaemons)
      .values({
        slug: 'open-games',
        repo: 'its-everdred/open-games',
        checkoutPath: checkout,
        unit: 'ogm-aiur@open-games',
        envFile: '/dev/null',
        port: 4998,
        status: 'running',
        createdAt: new Date().toISOString(),
      })
      .run();
    writeLock(join(checkout, 'games/castle-game'));
    const { app } = await makeApp(deps);

    const refused = await list(app);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ details: { assets: [SNIVEL] } });

    writeLock(join(checkout, 'games/castle-game'), 'free');
    expect((await list(app)).status).toBe(200);
  });
});
