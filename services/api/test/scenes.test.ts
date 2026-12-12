import { cpSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AssetsLock, SceneDoc, SceneRevision } from '@ogm/contracts';
import { schema } from '@ogm/db';
import { commitScene, emptyScene, sha256Canonical } from '@ogm/design-log';
import * as designLog from '@ogm/design-log';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';

import { createApp } from '../src/app/app.js';
import { issueSessionGrant } from '../src/artifacts/session-grants.js';
import { inspectGrant } from '../src/artifacts/grants.js';
import { ensureMainBranch } from '../src/design/store.js';
import { agentSceneRoutes } from '../src/internal/agent-scenes.js';
import { creatorAuthor } from '../src/scenes/store.js';
import { modelUrls } from '../src/scenes/routes.js';
import { readSceneFiles } from '../src/scenery/source.js';
import { ids, insertJob } from './budget/fixture.js';
import { asUser, demoteToPlayer, installUsers, makeApp, makeDeps, type TestUser } from './helpers.js';

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const user = (userId: string, displayName: string): TestUser => ({
  kind: 'user',
  userId,
  email: `${userId}@example.test`,
  displayName,
  platformRole: 'none',
  capability: 'creator',
});

const CHEST = 't3:dusk-helm/sprites/chest';
const GROUND = 't3:dusk-helm/sprites/ground';

function cave(): SceneDoc {
  return {
    ...emptyScene('dusk-helm', 'goblin-cave', 'smallscaleint'),
    bounds: { width: 4, height: 4 },
    layers: {
      floor: { kind: 'tiles', order: 0, tiles: { '0,0': { asset: GROUND, facing: 'E' } } },
      decor: { kind: 'tiles', order: 2, tiles: { '1,1': { asset: CHEST, facing: 'E' } } },
    },
  };
}

/** A checkout holding the cave as an agent left it in the repository (rev 1), and a lock with one iso sprite. */
function checkout() {
  const root = mkdtempSync(join(tmpdir(), 'ogm-scenes-'));
  roots.push(root);
  const game = join(root, 'games', 'dusk-helm');
  mkdirSync(join(game, 'scenes'), { recursive: true });
  const first = commitScene({
    head: { rev: 0, doc: emptyScene('dusk-helm', 'goblin-cave', 'smallscaleint') },
    log: [],
    doc: cave(),
    baseRev: 0,
    author: 'agent:1208',
    source: 'cli',
    label: 'convert',
    now: new Date('2026-11-22T00:00:00Z'),
  });
  if (!first.ok || !first.revision) throw new Error('fixture');
  writeFileSync(join(game, 'scenes', 'goblin-cave.scene.json'), JSON.stringify(first.head));
  writeFileSync(join(game, 'scenes', 'goblin-cave.revs.jsonl'), `${JSON.stringify(first.revision)}\n`);
  const sha = 'a'.repeat(64);
  writeFileSync(
    join(game, 'assets.lock.json'),
    JSON.stringify({
      version: 1,
      family: 'isometric-2d',
      pov: 'iso',
      assets: [
        {
          id: CHEST,
          path: 'Chest A1_E.png',
          source: 'vendored',
          sha256: sha,
          files: [{ path: 'Chest A1_N.png', sha256: 'b'.repeat(64) }],
          license: 'fixture',
          rights: { uses: [], audience: 'private', redistribution: 'in-build', attribution: null },
          added: '2026-11-01',
          meta: { sprite: { drawn_view: 'iso', facings: { E: 'Chest A1_E.png', N: 'Chest A1_N.png' } } },
        },
        {
          id: GROUND,
          path: 'ground.png',
          source: 'vendored',
          sha256: 'c'.repeat(64),
          license: 'fixture',
          rights: { uses: [], audience: 'private', redistribution: 'in-build', attribution: null },
          added: '2026-11-01',
        },
        {
          id: 't3:dusk-helm/sprites/unused',
          path: 'unused.png',
          source: 'vendored',
          sha256: 'd'.repeat(64),
          license: 'fixture',
          rights: { uses: [], audience: 'private', redistribution: 'in-build', attribution: null },
          added: '2026-11-01',
        },
      ],
    }),
  );
  return { root, game };
}

function setup(root: string) {
  const deps = makeDeps();
  installUsers(deps, [user(ids.creator, 'Kevin'), user(ids.other, 'Someone')]);
  const now = '2026-11-01T00:00:00.000Z';
  deps.db
    .insert(schema.games)
    .values({
      id: ids.game,
      ownerId: ids.creator,
      slug: 'dusk-helm',
      githubPath: 'games/dusk-helm',
      title: 'Dusk Helm',
      visibility: 'private',
      repoVisibility: 'private',
      createdAt: now,
    })
    .run();
  deps.db
    .insert(schema.gameDaemons)
    .values({
      slug: 'dusk-helm',
      repo: 'instance/games',
      checkoutPath: root,
      unit: 'dusk-helm.service',
      envFile: '/dusk-helm.env',
      port: 34568,
      status: 'idle',
      createdAt: now,
    })
    .run();
  return deps;
}

/** The internal routes as the game's daemon (hook secret `own`) sees them for ticket 1300. */
function agentApp(deps: ReturnType<typeof setup>) {
  insertJob(deps, { id: ids.running });
  deps.registry.ticketJobResolver = async (repo, ticket) =>
    repo === 'instance/games' && ticket === '1300'
      ? {
          jobId: ids.running,
          gameId: ids.game,
          repo,
          kind: 'feature',
          game: { title: 'Dusk Helm', family: 'any', pov: 'iso', genre: 'adventure', multiplayer: false },
        }
      : null;
  const internal = createApp(deps);
  internal.route(
    '/internal',
    agentSceneRoutes({
      identityForSecret: async (secret) =>
        secret === 'own'
          ? { repo: 'instance/games', slug: 'dusk-helm' }
          : secret === 'other'
            ? { repo: 'instance/games', slug: 'other' }
            : null,
    }),
  );
  return internal;
}

const json = (body: unknown, headers: Record<string, string> = {}) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

describe('shared scene store', () => {
  it('lists and reads a repository scene before the editor has opened it', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    const path = `/api/v1/games/${ids.game}/scenes`;
    const headers = asUser(ids.creator);
    expect(await (await app.request(path, { headers })).json()).toEqual({
      scenes: [{ scene: 'goblin-cave', rev: 1, hash: sha256Canonical(cave()) }],
    });
    expect(
      await (await app.request(`${path}/goblin-cave?rev=1&hash=${sha256Canonical(cave())}`, { headers })).json(),
    ).toEqual({
      head: { rev: 1, doc: cave() },
    });
    expect((await app.request(`${path}/goblin-cave?rev=2&hash=${sha256Canonical(cave())}`, { headers })).status).toBe(
      409,
    );
    expect(deps.db.select().from(schema.sceneHeads).all()).toEqual([]);
    const original = await readSceneFiles(root, 'games/dusk-helm', 'goblin-cave');
    if (!original) throw new Error('fixture');
    const changed = structuredClone(original.head.doc);
    changed.layers.floor!.tiles!['2,2'] = { asset: GROUND };
    const next = commitScene({
      ...original,
      doc: changed,
      baseRev: 1,
      author: 'agent:1208',
      source: 'cli',
      label: 'updated',
      now: new Date(),
    });
    if (!next.ok || !next.revision) throw new Error('fixture');
    const sceneRoot = join(root, 'games', 'dusk-helm', 'scenes');
    writeFileSync(join(sceneRoot, 'goblin-cave.scene.json'), JSON.stringify(next.head));
    writeFileSync(
      join(sceneRoot, 'goblin-cave.revs.jsonl'),
      [...original.log, next.revision].map((revision) => JSON.stringify(revision)).join('\n') + '\n',
    );
    expect(await (await app.request(path, { headers })).json()).toEqual({
      scenes: [{ scene: 'goblin-cave', rev: 2, hash: sha256Canonical(next.head.doc) }],
    });
    expect(
      await (await app.request(`${path}/goblin-cave?rev=2&hash=${sha256Canonical(next.head.doc)}`, { headers })).json(),
    ).toEqual({ head: next.head });
    expect(deps.db.select().from(schema.sceneHeads).all()).toEqual([]);
  });
  it('lists, reads and opens an unseeded repository scene after its game is renamed', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    deps.db
      .insert(schema.gameSlugs)
      .values({ slug: 'dusk-helm', gameId: ids.game, createdAt: new Date().toISOString() })
      .run();
    deps.db.update(schema.games).set({ slug: 'renamed-game' }).where(eq(schema.games.id, ids.game)).run();
    const headers = asUser(ids.creator);
    const base = `/api/v1/games/${ids.game}`;
    const ref = { scene: 'goblin-cave', rev: 1, hash: sha256Canonical(cave()) };
    expect(await (await app.request(`${base}/editor/scenes`, { headers })).json()).toMatchObject({
      scenes: [{ id: 'goblin-cave', rev: 1 }],
    });
    expect(await (await app.request(`${base}/scenes`, { headers })).json()).toEqual({ scenes: [ref] });
    expect(await (await app.request(`${base}/scenes/${ref.scene}?rev=1&hash=${ref.hash}`, { headers })).json()).toEqual(
      {
        head: { rev: 1, doc: cave() },
      },
    );
    const internal = agentApp(deps);
    const agentUrl = 'http://127.0.0.1/internal/jobs/by-ticket/1300/scenes/goblin-cave';
    expect((await internal.request(agentUrl, { headers: { authorization: 'Bearer other' } })).status).toBe(404);
    expect((await internal.request(agentUrl, { headers: { authorization: 'Bearer own' } })).status).toBe(200);
    expect((await app.request(`${base}/editor/scenes/${ref.scene}`, { headers })).status).toBe(200);
  });
  it('does not let a shared repository daemon read another game’s scene', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const sibling = 'sibling-game';
    deps.db
      .insert(schema.games)
      .values({
        id: sibling,
        ownerId: ids.other,
        slug: 'sibling',
        title: 'Sibling',
        visibility: 'private',
        repoVisibility: 'private',
        githubOwner: 'instance',
        githubRepo: 'games',
        githubPath: 'games/dusk-helm',
        createdAt: new Date().toISOString(),
      })
      .run();
    insertJob(deps, { id: 'sibling-job', gameId: sibling });
    deps.db
      .insert(schema.sceneHeads)
      .values({
        gameId: sibling,
        scene: 'goblin-cave',
        rev: 1,
        doc: JSON.stringify({ ...cave(), game: 'sibling' }),
        updatedAt: new Date().toISOString(),
      })
      .run();
    deps.registry.ticketJobResolver = async () => ({
      jobId: 'sibling-job',
      gameId: sibling,
      repo: 'instance/games',
      kind: 'feature',
      game: { title: 'Sibling', family: 'any', pov: 'iso', genre: 'adventure', multiplayer: false },
    });
    const internal = createApp(deps);
    internal.route(
      '/internal',
      agentSceneRoutes({ identityForSecret: async () => ({ repo: 'instance/games', slug: 'dusk-helm' }) }),
    );
    const url = 'http://127.0.0.1/internal/jobs/by-ticket/1300/scenes/goblin-cave';
    expect((await internal.request(url, { headers: { authorization: 'Bearer own' } })).status).toBe(404);
  });
  it('creates a blank model scene for the editor without replacing an existing scene', async () => {
    const { root } = checkout();
    const { app } = await makeApp(setup(root));
    const path = `/api/v1/games/${ids.game}/editor/scenes/new-room`;
    const options = { method: 'POST', headers: asUser(ids.creator) };
    const response = await app.request(path, options);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      rev: 1,
      doc: { game: 'dusk-helm', scene: 'new-room', packAdapter: 'models-3d', layers: { objects: { kind: 'objects' } } },
    });
    expect((await app.request(path, options)).status).toBe(409);
    expect((await app.request(path, { method: 'POST', headers: asUser(ids.other) })).ok).toBe(false);
  });
  it('keeps missing pre-existing scenes distinct from creation conflicts', async () => {
    const { root } = checkout();
    const { app } = await makeApp(setup(root));
    const doc = { ...cave(), scene: 'missing' };
    const response = await app.request(
      `/api/v1/games/${ids.game}/editor/scenes/missing/revisions`,
      json({ baseRev: 1, doc }, asUser(ids.creator)),
    );
    expect(response.status).toBe(404);
  });
  it('keeps the creator layer protected while agents can add their own model layer', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    const created = await app.request(`/api/v1/games/${ids.game}/editor/scenes/new-room`, {
      method: 'POST',
      headers: asUser(ids.creator),
    });
    const head = (await created.json()) as { rev: number; doc: SceneDoc };
    expect(head.doc.layers.objects?.lockedBy).toBe('creator');
    const internal = agentApp(deps);
    const path = 'http://127.0.0.1/internal/jobs/by-ticket/1300/scenes/new-room';
    const headers = { authorization: 'Bearer own' };
    const blocked = structuredClone(head.doc);
    blocked.objects.wall = { asset: 't1:kenney/wall', layer: 'objects', pose: { x: 1, y: 1 } };
    expect(
      await (await internal.request(path, json({ baseRev: head.rev, doc: blocked }, headers))).json(),
    ).toMatchObject({
      ok: false,
      conflicts: [expect.objectContaining({ unit: 'object:wall', reason: 'creator_locked' })],
    });
    const allowed = structuredClone(head.doc);
    allowed.layers['agent-objects'] = { kind: 'objects', order: 1 };
    allowed.objects.wall = { asset: 't1:kenney/wall', layer: 'agent-objects', pose: { x: 1, y: 1 } };
    expect(
      await (await internal.request(path, json({ baseRev: head.rev, doc: allowed }, headers))).json(),
    ).toMatchObject({
      ok: true,
      head: { rev: head.rev + 1 },
    });
  });
  it('does not create a scene when the repository checkout is unavailable', async () => {
    const { root, game } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    renameSync(game, `${game}-offline`);
    const response = await app.request(`/api/v1/games/${ids.game}/editor/scenes/goblin-cave`, {
      method: 'POST',
      headers: asUser(ids.creator),
    });
    expect(response.status).toBe(503);
    const revision = await app.request(
      `/api/v1/games/${ids.game}/editor/scenes/goblin-cave/revisions`,
      json({ baseRev: 0, doc: cave() }, asUser(ids.creator)),
    );
    expect(revision.status).toBe(503);
    expect(deps.db.select().from(schema.sceneHeads).all()).toEqual([]);
    renameSync(`${game}-offline`, game);
    expect((await readSceneFiles(root, 'games/dusk-helm', 'goblin-cave'))?.head.doc).toEqual(cave());
  });
  it('does not shadow a repository scene whose revision log cannot be read', async () => {
    const { root, game } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    writeFileSync(join(game, 'scenes', 'goblin-cave.revs.jsonl'), 'not valid json\n');
    const response = await app.request(`/api/v1/games/${ids.game}/editor/scenes/goblin-cave`, {
      method: 'POST',
      headers: asUser(ids.creator),
    });
    expect(response.status).toBe(409);
    const revision = await app.request(
      `/api/v1/games/${ids.game}/editor/scenes/goblin-cave/revisions`,
      json({ baseRev: 0, doc: cave() }, asUser(ids.creator)),
    );
    expect(revision.status).toBe(409);
    expect(deps.db.select().from(schema.sceneHeads).all()).toEqual([]);
  });
  it('does not create a scene while its scenes directory is a dangling symlink', async () => {
    const { root, game } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    renameSync(join(game, 'scenes'), join(game, 'scenes-offline'));
    symlinkSync('missing-target', join(game, 'scenes'));
    const response = await app.request(`/api/v1/games/${ids.game}/editor/scenes/goblin-cave`, {
      method: 'POST',
      headers: asUser(ids.creator),
    });
    expect(response.status).toBe(503);
    expect(deps.db.select().from(schema.sceneHeads).all()).toEqual([]);
  });
  it('offers only locked GLB models through the authenticated asset route', () => {
    const lock = {
      assets: [
        { id: 'model', path: 'Models/Stone Wall.GLB', sha256: 'a'.repeat(64) },
        { id: 'texture', path: 'texture.png', sha256: 'b'.repeat(64) },
      ],
    } as AssetsLock;
    expect(modelUrls('game', lock)).toEqual({
      model: `/api/v1/games/game/scenery/assets/0/${'a'.repeat(64)}/Models/Stone%20Wall.GLB`,
    });
  });
  it('creates a model scene as the creator and exposes its saved revision', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    const doc: SceneDoc = {
      schemaVersion: 1,
      game: 'dusk-helm',
      scene: 'new-room',
      packAdapter: 'models-3d',
      bounds: { width: 4, height: 4 },
      layers: { objects: { kind: 'objects', order: 0 } },
      objects: { wall: { asset: 't1:kenney/wall', layer: 'objects', pose: { x: 1, y: 2 }, rotation: 90 } },
      hd2d: {},
    };
    const headers = asUser(ids.creator);
    const path = `/api/v1/games/${ids.game}`;
    const saved = await app.request(`${path}/editor/scenes/new-room/revisions`, json({ baseRev: 0, doc }, headers));
    expect(saved.status).toBe(200);
    const result = (await saved.json()) as { rev: number; doc: SceneDoc };
    expect(result.rev).toBe(1);
    const read = await app.request(`${path}/scenes/new-room?rev=${result.rev}&hash=${sha256Canonical(result.doc)}`, {
      headers,
    });
    expect(await read.json()).toEqual({ head: { rev: result.rev, doc: result.doc } });
    expect(
      (await app.request(`${path}/editor/scenes/other/revisions`, json({ baseRev: 0, doc }, headers))).status,
    ).toBe(400);
  });
  it('exposes the saved scene head for play without granting editing or leaking other games', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    const editor = `/api/v1/games/${ids.game}/editor/scenes/goblin-cave`;
    const runtime = `/api/v1/games/${ids.game}/scenes`;
    const headers = asUser(ids.creator);
    const opened = (await (await app.request(editor, { headers })).json()) as { rev: number; doc: SceneDoc };
    const doc = structuredClone(opened.doc);
    doc.layers.floor!.tiles!['2,2'] = { asset: GROUND };
    const saved = (await (
      await app.request(`${editor}/revisions`, json({ baseRev: opened.rev, doc }, headers))
    ).json()) as { rev: number; doc: SceneDoc };
    expect((await app.request(runtime)).status).toBe(401);
    expect((await app.request(runtime, { headers: asUser(ids.other) })).status).toBe(404);
    const result = await app.request(runtime, { headers });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({
      scenes: [{ scene: 'goblin-cave', rev: saved.rev, hash: sha256Canonical(saved.doc) }],
    });
    const read = await app.request(`${runtime}/goblin-cave?rev=${saved.rev}&hash=${sha256Canonical(saved.doc)}`, {
      headers,
    });
    expect(await read.json()).toEqual({ head: { rev: saved.rev, doc: saved.doc } });
    expect(
      (await app.request(`${runtime}/goblin-cave?rev=${opened.rev}&hash=${sha256Canonical(saved.doc)}`, { headers }))
        .status,
    ).toBe(409);
    expect((await app.request(`${runtime}/missing?rev=1&hash=${sha256Canonical(saved.doc)}`, { headers })).status).toBe(
      404,
    );
    const now = new Date('2026-11-01T00:00:00Z');
    deps.db
      .insert(schema.user)
      .values({
        id: ids.other,
        email: `${ids.other}@example.test`,
        name: 'Someone',
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    deps.db
      .insert(schema.gameAccess)
      .values({
        gameId: ids.game,
        email: `${ids.other}@example.test`,
        access: 'play',
        updatedBy: ids.creator,
        updatedAt: now.toISOString(),
      })
      .run();
    expect((await app.request(runtime, { headers: asUser(ids.other) })).ok).toBe(false);
    expect((await app.request(`${editor}/revisions`, json({ baseRev: saved.rev, doc }, asUser(ids.other)))).ok).toBe(
      false,
    );
  });
  it('does not expose live editor heads to QA users who own or have an edit grant', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const now = new Date();
    deps.db
      .insert(schema.user)
      .values({
        id: ids.other,
        email: `${ids.other}@example.test`,
        name: 'QA',
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    deps.db
      .insert(schema.gameAccess)
      .values({
        gameId: ids.game,
        email: `${ids.other}@example.test`,
        access: 'edit',
        updatedBy: ids.creator,
        updatedAt: now.toISOString(),
      })
      .run();
    deps.registry.principalResolvers.unshift(async (c) => {
      const id = c.req.header('x-qa-user');
      return id === ids.creator || id === ids.other
        ? { kind: 'user', userId: id, displayName: 'QA', platformRole: 'qa', capability: 'creator' }
        : null;
    });
    const { app } = await makeApp(deps);
    for (const id of [ids.creator, ids.other]) {
      const headers = { 'x-qa-user': id };
      expect((await app.request(`/api/v1/games/${ids.game}/scenes`, { headers })).status).toBe(404);
      expect((await app.request(`/api/v1/games/${ids.game}/editor/scenes/goblin-cave`, { headers })).status).toBe(403);
    }
  });
  it('reads a saved runtime head without loading the scene revision history', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    const headers = asUser(ids.creator);
    const base = `/api/v1/games/${ids.game}`;
    const opened = await app.request(`${base}/editor/scenes/goblin-cave`, { headers });
    expect(opened.status).toBe(200);
    deps.db
      .update(schema.sceneRevisions)
      .set({ revision: 'unreadable' })
      .where(eq(schema.sceneRevisions.gameId, ids.game))
      .run();
    const response = await app.request(`${base}/scenes/goblin-cave?rev=1&hash=${sha256Canonical(cave())}`, { headers });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ head: { rev: 1, doc: cave() } });
  });
  it('serves only a published scene snapshot to a player without edit access', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    const owner = asUser(ids.creator);
    const player = asUser(ids.other);
    const base = `/api/v1/games/${ids.game}`;
    const editor = `${base}/editor/scenes/goblin-cave`;
    const opened = (await (await app.request(editor, { headers: owner })).json()) as { rev: number; doc: SceneDoc };
    const edited = structuredClone(opened.doc);
    edited.layers.floor!.tiles!['2,2'] = { asset: GROUND };
    const result = (await (
      await app.request(`${editor}/revisions`, json({ baseRev: opened.rev, doc: edited }, owner))
    ).json()) as {
      rev: number;
      doc: SceneDoc;
    };
    const saved = { rev: result.rev, doc: result.doc };
    expect((await app.request(`${base}/scenes?build=build-1`, { headers: player })).status).toBe(404);

    const now = new Date();
    deps.db
      .insert(schema.user)
      .values({
        id: ids.other,
        email: `${ids.other}@example.test`,
        name: 'Player',
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    deps.db
      .insert(schema.gameAccess)
      .values({
        gameId: ids.game,
        email: `${ids.other}@example.test`,
        access: 'play',
        updatedBy: ids.creator,
        updatedAt: now.toISOString(),
      })
      .run();
    demoteToPlayer(deps, `${ids.other}@example.test`);
    const branch = ensureMainBranch(deps.sqlite, ids.game, { id: 'branch-1', now });
    deps.db
      .insert(schema.builds)
      .values({
        id: 'build-1',
        gameId: ids.game,
        branchId: branch.id,
        gitSha: 'a'.repeat(40),
        sdkVersion: '1',
        saveSchemaVersion: 1,
        achievementCatalogHash: 'b'.repeat(64),
        status: 'tested',
        artifact: 'present',
        artifactPath: 'build-1',
        createdAt: now.toISOString(),
      })
      .run();
    deps.db.update(schema.branches).set({ latestBuildId: 'build-1' }).where(eq(schema.branches.id, branch.id)).run();
    const dist = join(deps.config.gamesRoot, ids.game, 'build-1');
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, '.complete'), 'complete');
    const runtime = `${base}/scenes?build=build-1`;
    expect(await (await app.request(runtime, { headers: player })).json()).toEqual({ scenes: [] });
    symlinkSync('missing-pool', join(dist, 'scene-pool.v1.json'));
    expect((await app.request(runtime, { headers: player })).status).toBe(503);
    rmSync(join(dist, 'scene-pool.v1.json'));
    writeFileSync(join(dist, 'scene-pool.v1.json'), 'invalid');
    expect((await app.request(runtime, { headers: player })).status).toBe(503);
    writeFileSync(
      join(dist, 'scene-pool.v1.json'),
      JSON.stringify({ version: 1, scenes: [{ ...saved, doc: { ...saved.doc, game: 'other' } }] }),
    );
    expect((await app.request(runtime, { headers: player })).status).toBe(503);
    writeFileSync(join(dist, 'scene-pool.v1.json'), JSON.stringify({ version: 1, scenes: [saved] }));

    const ref = { scene: 'goblin-cave', rev: saved.rev, hash: sha256Canonical(saved.doc) };
    const hashing = vi.spyOn(designLog, 'sha256Canonical');
    const simultaneous = await Promise.all(Array.from({ length: 8 }, () => app.request(runtime, { headers: player })));
    expect(simultaneous.every((response) => response.status === 200)).toBe(true);
    expect(hashing).toHaveBeenCalledTimes(1);
    hashing.mockRestore();
    expect(await (await app.request(runtime, { headers: player })).json()).toEqual({ scenes: [ref] });
    const read = `${base}/scenes/${ref.scene}?build=build-1&rev=${ref.rev}&hash=${ref.hash}`;
    expect(await (await app.request(read, { headers: player })).json()).toEqual({ head: saved });
    expect(
      (
        await app.request(`${base}/scenes/${ref.scene}?build=build-1&rev=${ref.rev}&hash=${'0'.repeat(64)}`, {
          headers: player,
        })
      ).status,
    ).toBe(409);
    expect((await app.request(`${base}/scenes?build=other`, { headers: player })).status).toBe(404);
    deps.db
      .insert(schema.builds)
      .values({
        id: 'build-older',
        gameId: ids.game,
        branchId: branch.id,
        gitSha: 'c'.repeat(40),
        sdkVersion: '1',
        saveSchemaVersion: 1,
        achievementCatalogHash: 'b'.repeat(64),
        status: 'tested',
        artifact: 'present',
        artifactPath: 'build-older',
        createdAt: new Date(now.getTime() - 60_000).toISOString(),
      })
      .run();
    const oldDist = join(deps.config.gamesRoot, ids.game, 'build-older');
    mkdirSync(oldDist, { recursive: true });
    writeFileSync(join(oldDist, '.complete'), 'complete');
    writeFileSync(join(oldDist, 'scene-pool.v1.json'), JSON.stringify({ version: 1, scenes: [saved] }));
    expect((await app.request(`${base}/scenes?build=build-older`, { headers: player })).status).toBe(404);
    const qaId = 'qa-user';
    deps.db
      .insert(schema.user)
      .values({ id: qaId, email: 'qa@example.test', name: 'QA', emailVerified: true, createdAt: now, updatedAt: now })
      .run();
    deps.db
      .insert(schema.session)
      .values({
        id: 'qa-session',
        userId: qaId,
        token: 'qa-token',
        expiresAt: new Date(now.getTime() + 3_600_000),
        createdAt: now,
        updatedAt: now,
      })
      .run();
    deps.registry.principalResolvers.unshift(async (c) =>
      c.req.header('x-qa-user') === qaId || c.req.header('authorization') === 'Bearer qa-token'
        ? { kind: 'user', userId: qaId, displayName: 'QA', platformRole: 'qa', capability: 'creator' }
        : null,
    );
    const ownerGrant = issueSessionGrant(deps, 'qa-session', qaId, ids.game, 'build-older', 'owner');
    expect((await inspectGrant(deps, ownerGrant, ids.game, 'build-older')).allowed).toBe(true);
    expect(
      (
        await app.request(`${base}/scenes?build=build-older`, {
          headers: { 'x-qa-user': qaId, 'x-ogm-scene-grant': ownerGrant },
        })
      ).status,
    ).toBe(404);
    expect((await app.request(`${editor}/revisions`, json({ baseRev: saved.rev, doc: edited }, player))).status).toBe(
      403,
    );

    const next = structuredClone(saved.doc);
    next.layers.floor!.tiles!['3,3'] = { asset: GROUND };
    expect((await app.request(`${editor}/revisions`, json({ baseRev: saved.rev, doc: next }, owner))).status).toBe(200);
    expect(await (await app.request(read, { headers: player })).json()).toEqual({ head: saved });
    deps.db
      .insert(schema.gameSlugs)
      .values({ slug: 'dusk-helm', gameId: ids.game, createdAt: now.toISOString() })
      .run();
    deps.db.update(schema.games).set({ slug: 'dusk-helm-renamed' }).where(eq(schema.games.id, ids.game)).run();
    const renamed = saved;
    const renamedRef = ref;
    expect(await (await app.request(runtime, { headers: player })).json()).toEqual({ scenes: [renamedRef] });
    const renamedRead = `${base}/scenes/${ref.scene}?build=build-1&rev=${ref.rev}&hash=${renamedRef.hash}`;
    expect(await (await app.request(renamedRead, { headers: player })).json()).toEqual({ head: renamed });

    deps.db
      .insert(schema.session)
      .values({
        id: 'scene-session',
        userId: ids.other,
        token: 'scene-token',
        expiresAt: new Date(now.getTime() + 3_600_000),
        createdAt: now,
        updatedAt: now,
      })
      .run();
    deps.registry.principalResolvers.push(async (c) =>
      c.req.header('authorization') === 'Bearer scene-token'
        ? { kind: 'user', userId: ids.other, displayName: 'Player', platformRole: 'none', capability: 'player' }
        : null,
    );
    const access = await app.request(`${base}/scene-access?build=build-1`, {
      headers: { authorization: 'Bearer scene-token' },
    });
    expect(access.status).toBe(200);
    const { grant } = (await access.json()) as { grant: string };
    expect((await inspectGrant(deps, grant, ids.game, 'build-1')).kind).toBe('player');
    const qaAccess = await app.request(`${base}/scene-access?build=build-1`, {
      headers: { authorization: 'Bearer qa-token' },
    });
    expect(qaAccess.status).toBe(200);
    const { grant: qaPlayerGrant } = (await qaAccess.json()) as { grant: string };
    expect((await inspectGrant(deps, qaPlayerGrant, ids.game, 'build-1')).kind).toBe('player');
    deps.db
      .insert(schema.builds)
      .values({
        id: 'build-2',
        gameId: ids.game,
        branchId: branch.id,
        gitSha: 'd'.repeat(40),
        sdkVersion: '1',
        saveSchemaVersion: 1,
        achievementCatalogHash: 'b'.repeat(64),
        status: 'tested',
        artifact: 'present',
        artifactPath: 'build-2',
        createdAt: new Date(now.getTime() + 1000).toISOString(),
      })
      .run();
    deps.db.update(schema.branches).set({ latestBuildId: 'build-2' }).where(eq(schema.branches.id, branch.id)).run();
    expect((await app.request(renamedRead, { headers: player })).status).toBe(404);
    expect((await app.request(renamedRead, { headers: { ...player, 'x-ogm-scene-grant': 'invalid' } })).status).toBe(
      404,
    );
    expect(
      await (await app.request(renamedRead, { headers: { ...player, 'x-ogm-scene-grant': grant } })).json(),
    ).toEqual({ head: renamed });
    expect(
      await (
        await app.request(renamedRead, { headers: { 'x-qa-user': qaId, 'x-ogm-scene-grant': qaPlayerGrant } })
      ).json(),
    ).toEqual({ head: renamed });

    deps.config.artifactReleaseGate = true;
    deps.db
      .insert(schema.overrideSnapshots)
      .values({
        id: 'snapshot-1',
        gameId: ids.game,
        branchId: branch.id,
        buildId: 'build-1',
        headRev: 0,
        sha256: 'e'.repeat(64),
        entriesJson: '[]',
        entityOpsJson: '[]',
        createdAt: now.toISOString(),
      })
      .run();
    deps.db
      .insert(schema.releases)
      .values({
        id: 'release-1',
        gameId: ids.game,
        seq: 1,
        version: '1.0.0',
        buildId: 'build-1',
        snapshotId: 'snapshot-1',
        gitTag: 'game/v1',
        kind: 'publish',
        changelogJson: '{}',
        publishedBy: ids.creator,
        publishedAt: now.toISOString(),
      })
      .run();
    deps.db.update(schema.games).set({ publishedReleaseId: 'release-1' }).where(eq(schema.games.id, ids.game)).run();
    expect(await (await app.request(runtime, { headers: player })).json()).toEqual({ scenes: [renamedRef] });
    expect((await app.request(`${base}/scenes?build=build-2`, { headers: player })).status).toBe(404);

    // A rollback also revokes grants for builds superseded earlier in the same release sequence.
    const release = (seq: number, buildId: string, kind: 'publish' | 'rollback') => {
      deps.db
        .insert(schema.overrideSnapshots)
        .values({
          id: `snapshot-${seq}`,
          gameId: ids.game,
          branchId: branch.id,
          buildId,
          headRev: seq,
          sha256: 'e'.repeat(64),
          entriesJson: '[]',
          entityOpsJson: '[]',
          createdAt: now.toISOString(),
        })
        .run();
      deps.db
        .insert(schema.releases)
        .values({
          id: `release-${seq}`,
          gameId: ids.game,
          seq,
          version: `1.0.${seq}`,
          buildId,
          snapshotId: `snapshot-${seq}`,
          gitTag: `game/v${seq}`,
          kind,
          changelogJson: '{}',
          publishedBy: ids.creator,
          publishedAt: now.toISOString(),
        })
        .run();
      deps.db
        .update(schema.games)
        .set({ publishedReleaseId: `release-${seq}` })
        .where(eq(schema.games.id, ids.game))
        .run();
    };
    release(2, 'build-older', 'publish');
    release(3, 'build-1', 'publish');
    const priorGrant = (await (
      await app.request(`${base}/scene-access?build=build-1`, {
        headers: { authorization: 'Bearer scene-token' },
      })
    ).json()) as { grant: string };
    release(4, 'build-2', 'publish');
    const priorHeaders = { ...player, 'x-ogm-scene-grant': priorGrant.grant };
    expect((await app.request(renamedRead, { headers: priorHeaders })).status).toBe(200);
    release(5, 'build-older', 'rollback');
    expect((await app.request(renamedRead, { headers: priorHeaders })).status).toBe(404);

    // Republishing and then replacing the build starts a new grace period.
    release(6, 'build-1', 'publish');
    const renewed = (await (
      await app.request(`${base}/scene-access?build=build-1`, {
        headers: { authorization: 'Bearer scene-token' },
      })
    ).json()) as { grant: string };
    release(7, 'build-2', 'publish');
    expect(
      (await app.request(renamedRead, { headers: { ...player, 'x-ogm-scene-grant': renewed.grant } })).status,
    ).toBe(200);

    const parentId = 'parent-game';
    deps.db
      .insert(schema.games)
      .values({
        id: parentId,
        ownerId: ids.creator,
        slug: 'source-game',
        title: 'Source',
        visibility: 'private',
        repoVisibility: 'private',
        createdAt: now.toISOString(),
      })
      .run();
    const parentBranch = ensureMainBranch(deps.sqlite, parentId, { id: 'parent-branch', now });
    deps.db
      .insert(schema.builds)
      .values({
        id: 'parent-build',
        gameId: parentId,
        branchId: parentBranch.id,
        gitSha: 'f'.repeat(40),
        sdkVersion: '1',
        saveSchemaVersion: 1,
        achievementCatalogHash: 'b'.repeat(64),
        status: 'tested',
        artifact: 'present',
        artifactPath: dist,
        createdAt: now.toISOString(),
      })
      .run();
    deps.db
      .insert(schema.overrideSnapshots)
      .values({
        id: 'parent-snapshot',
        gameId: parentId,
        branchId: parentBranch.id,
        buildId: 'parent-build',
        headRev: 0,
        sha256: 'e'.repeat(64),
        entriesJson: '[]',
        entityOpsJson: '[]',
        createdAt: now.toISOString(),
      })
      .run();
    deps.db
      .insert(schema.releases)
      .values({
        id: 'parent-release',
        gameId: parentId,
        seq: 1,
        version: '1.0.0',
        buildId: 'parent-build',
        snapshotId: 'parent-snapshot',
        gitTag: 'source/v1',
        kind: 'publish',
        changelogJson: '{}',
        publishedBy: ids.creator,
        publishedAt: now.toISOString(),
      })
      .run();
    const forkId = 'fork-game';
    deps.db
      .insert(schema.games)
      .values({
        id: forkId,
        ownerId: ids.creator,
        slug: 'fork-game',
        title: 'Fork',
        visibility: 'private',
        repoVisibility: 'private',
        forkedFromGameId: parentId,
        forkedFromReleaseId: 'parent-release',
        createdAt: now.toISOString(),
      })
      .run();
    deps.db
      .insert(schema.gameAccess)
      .values({
        gameId: forkId,
        email: `${ids.other}@example.test`,
        access: 'play',
        updatedBy: ids.creator,
        updatedAt: now.toISOString(),
      })
      .run();
    const forkBranch = ensureMainBranch(deps.sqlite, forkId, { id: 'fork-branch', now });
    deps.db
      .insert(schema.builds)
      .values({
        id: 'fork-build',
        gameId: forkId,
        branchId: forkBranch.id,
        gitSha: '1'.repeat(40),
        sdkVersion: '1',
        saveSchemaVersion: 1,
        achievementCatalogHash: 'b'.repeat(64),
        status: 'tested',
        artifact: 'present',
        artifactPath: dist,
        createdAt: now.toISOString(),
      })
      .run();
    deps.db
      .insert(schema.overrideSnapshots)
      .values({
        id: 'fork-snapshot',
        gameId: forkId,
        branchId: forkBranch.id,
        buildId: 'fork-build',
        headRev: 0,
        sha256: 'e'.repeat(64),
        entriesJson: '[]',
        entityOpsJson: '[]',
        createdAt: now.toISOString(),
      })
      .run();
    deps.db
      .insert(schema.releases)
      .values({
        id: 'fork-release',
        gameId: forkId,
        seq: 1,
        version: '1.0.0',
        buildId: 'fork-build',
        snapshotId: 'fork-snapshot',
        gitTag: 'fork/v1',
        kind: 'publish',
        changelogJson: '{}',
        publishedBy: ids.creator,
        publishedAt: now.toISOString(),
      })
      .run();
    deps.db.update(schema.games).set({ publishedReleaseId: 'fork-release' }).where(eq(schema.games.id, forkId)).run();
    mkdirSync(join(deps.config.gamesRoot, forkId), { recursive: true });
    symlinkSync(dist, join(deps.config.gamesRoot, forkId, 'fork-build'), 'dir');
    const inherited = { ...saved, doc: { ...saved.doc, game: 'source-game' } };
    writeFileSync(join(dist, 'scene-pool.v1.json'), JSON.stringify({ version: 1, scenes: [inherited] }));
    const inheritedRef = { ...ref, hash: sha256Canonical(inherited.doc) };
    const forkRuntime = `/api/v1/games/${forkId}/scenes?build=fork-build`;
    expect(await (await app.request(forkRuntime, { headers: player })).json()).toEqual({ scenes: [inheritedRef] });
    expect(
      await (
        await app.request(
          `/api/v1/games/${forkId}/scenes/${ref.scene}?build=fork-build&rev=${ref.rev}&hash=${inheritedRef.hash}`,
          { headers: player },
        )
      ).json(),
    ).toEqual({ head: inherited });

    // A fork copies its source files without rewriting scene ownership in their revision history.
    const forkPath = join(root, 'games', 'fork-game');
    cpSync(join(root, 'games', 'dusk-helm'), forkPath, { recursive: true });
    const inheritedDoc = { ...cave(), game: 'source-game' };
    const inheritedCommit = commitScene({
      head: { rev: 0, doc: emptyScene('source-game', 'goblin-cave', 'smallscaleint') },
      log: [],
      doc: inheritedDoc,
      baseRev: 0,
      author: 'agent:1208',
      source: 'cli',
      label: 'convert',
      now,
    });
    if (!inheritedCommit.ok || !inheritedCommit.revision) throw new Error('fixture');
    writeFileSync(join(forkPath, 'scenes', 'goblin-cave.scene.json'), JSON.stringify(inheritedCommit.head));
    writeFileSync(join(forkPath, 'scenes', 'goblin-cave.revs.jsonl'), `${JSON.stringify(inheritedCommit.revision)}\n`);
    deps.db.update(schema.games).set({ githubPath: 'games/fork-game' }).where(eq(schema.games.id, forkId)).run();
    deps.db
      .insert(schema.gameDaemons)
      .values({
        slug: 'fork-game',
        repo: 'instance/games',
        checkoutPath: root,
        unit: 'fork.service',
        envFile: '/fork.env',
        port: 34569,
        status: 'idle',
        createdAt: now.toISOString(),
      })
      .run();
    const forkEditor = `/api/v1/games/${forkId}`;
    const forkRef = { scene: 'goblin-cave', rev: 1, hash: sha256Canonical(inheritedDoc) };
    const forkHeadPath = join(forkPath, 'scenes', 'goblin-cave.scene.json');
    writeFileSync(
      forkHeadPath,
      JSON.stringify({ ...inheritedCommit.head, doc: { ...inheritedDoc, game: 'unrelated' } }),
    );
    expect(await (await app.request(`${forkEditor}/scenes`, { headers: owner })).json()).toEqual({ scenes: [] });
    expect(
      (await app.request(`${forkEditor}/scenes/goblin-cave?rev=1&hash=${forkRef.hash}`, { headers: owner })).status,
    ).toBe(404);
    writeFileSync(forkHeadPath, JSON.stringify(inheritedCommit.head));
    expect(await (await app.request(`${forkEditor}/editor/scenes`, { headers: owner })).json()).toMatchObject({
      scenes: [{ id: 'goblin-cave', rev: 1 }],
    });
    expect(await (await app.request(`${forkEditor}/scenes`, { headers: owner })).json()).toEqual({ scenes: [forkRef] });
    expect(
      await (
        await app.request(`${forkEditor}/scenes/goblin-cave?rev=1&hash=${forkRef.hash}`, { headers: owner })
      ).json(),
    ).toEqual({ head: { rev: 1, doc: inheritedDoc } });
    expect((await app.request(`${forkEditor}/editor/scenes/goblin-cave`, { headers: owner })).status).toBe(200);

    // The fork can include that same saved scene in a later build of its own.
    const forkArtifact = join(deps.config.gamesRoot, forkId, 'fork-build');
    rmSync(forkArtifact);
    mkdirSync(forkArtifact);
    writeFileSync(join(forkArtifact, '.complete'), 'complete');
    writeFileSync(join(forkArtifact, 'scene-pool.v1.json'), JSON.stringify({ version: 1, scenes: [inherited] }));
    deps.db.update(schema.builds).set({ artifactPath: forkArtifact }).where(eq(schema.builds.id, 'fork-build')).run();
    expect(await (await app.request(forkRuntime, { headers: player })).json()).toEqual({ scenes: [inheritedRef] });

    writeFileSync(
      join(forkArtifact, 'scene-pool.v1.json'),
      JSON.stringify({
        version: 1,
        scenes: [{ ...inherited, doc: { ...inherited.doc, game: 'unrelated' } }],
      }),
    );
    expect((await app.request(forkRuntime, { headers: player })).status).toBe(503);
  });
  it('rejects a different scene document that reuses the listed revision number', async () => {
    const { root } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    const headers = asUser(ids.creator);
    const path = `/api/v1/games/${ids.game}/scenes`;
    const listed = (await (await app.request(path, { headers })).json()) as {
      scenes: { scene: string; rev: number; hash: string }[];
    };
    const ref = listed.scenes[0]!;
    expect(ref.hash).toBe(sha256Canonical(cave()));
    const replacement = cave();
    replacement.layers.floor!.tiles!['2,2'] = { asset: GROUND };
    deps.db
      .insert(schema.sceneHeads)
      .values({
        gameId: ids.game,
        scene: ref.scene,
        rev: ref.rev,
        doc: JSON.stringify(replacement),
        updatedAt: new Date().toISOString(),
      })
      .run();
    const response = await app.request(`${path}/${ref.scene}?rev=${ref.rev}&hash=${ref.hash}`, { headers });
    expect(response.status).toBe(409);
  });
  it("saves Kevin's map edits as his revisions, which the agent pulls and cannot overwrite", async () => {
    const { root } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    const sceneUrl = `/api/v1/games/${ids.game}/editor/scenes/goblin-cave`;

    expect((await app.request(sceneUrl)).status).toBe(401);
    expect((await app.request(sceneUrl, { headers: asUser(ids.other) })).status).toBe(404);
    const opened = await app.request(sceneUrl, { headers: asUser(ids.creator) });
    expect(opened.status).toBe(200);
    const open = (await opened.json()) as { rev: number; doc: SceneDoc; author: string; sprites: unknown };
    // The first open starts the shared store from the repository's copy, history included.
    expect(open).toMatchObject({ rev: 1, author: 'agent:1208', doc: cave() });
    // A game-made floor drawn once is drawn from its own file; a locked image the scene does not use is not offered.
    expect(open.sprites).toEqual({
      [GROUND]: { facings: { E: `/api/v1/games/${ids.game}/scenery/assets/1/${'c'.repeat(64)}/ground.png` } },
      [CHEST]: {
        facings: {
          E: `/api/v1/games/${ids.game}/scenery/assets/0/${'a'.repeat(64)}/Chest%20A1_E.png`,
          N: `/api/v1/games/${ids.game}/scenery/assets/0/${'a'.repeat(64)}/Chest%20A1_N.png`,
        },
      },
    });

    // Kevin moves the chest and paints a floor cell.
    const edited = structuredClone(open.doc);
    delete edited.layers.decor!.tiles!['1,1'];
    edited.layers.decor!.tiles!['2,2'] = { asset: CHEST, facing: 'N' };
    edited.layers.floor!.tiles!['1,0'] = { asset: GROUND, facing: 'E' };
    const saveUrl = `${sceneUrl}/revisions`;
    expect((await app.request(saveUrl, json({ baseRev: 1, doc: edited }, asUser(ids.other)))).status).toBe(404);
    const saved = await app.request(
      saveUrl,
      json({ baseRev: 1, doc: edited, label: 'Moved the chest' }, asUser(ids.creator)),
    );
    expect(saved.status).toBe(200);
    const after = (await saved.json()) as { rev: number; doc: SceneDoc };
    expect(after.rev).toBe(2);
    expect(after.doc.layers.decor!.tiles!['2,2']).toEqual({ asset: CHEST, facing: 'N', lockedBy: 'creator' });

    // Reload: the store, not the repository copy, is what opens and what the scene chips list.
    const reopened = (await (await app.request(sceneUrl, { headers: asUser(ids.creator) })).json()) as {
      rev: number;
      author: string;
    };
    expect(reopened).toMatchObject({ rev: 2, author: 'kevin' });
    const list = await app.request(`/api/v1/games/${ids.game}/editor/scenes`, { headers: asUser(ids.creator) });
    expect(((await list.json()) as { scenes: unknown[] }).scenes).toEqual([
      expect.objectContaining({ id: 'goblin-cave', rev: 2, author: 'kevin' }),
    ]);

    // The agent's daemon reads the same store for its own ticket.
    const internal = agentApp(deps);
    const agentUrl = 'http://127.0.0.1/internal/jobs/by-ticket/1300/scenes/goblin-cave';
    const auth = (secret: string) => ({ authorization: `Bearer ${secret}` });
    expect((await internal.request(agentUrl)).status).toBe(401);
    expect((await internal.request(agentUrl, { headers: auth('other') })).status).toBe(404);
    expect((await internal.request(agentUrl.replace('1300', '9'), { headers: auth('own') })).status).toBe(404);
    const pulled = (await (await internal.request(agentUrl, { headers: auth('own') })).json()) as {
      head: { rev: number; doc: SceneDoc };
      log: { author: string; source: string }[];
    };
    expect(pulled.head.rev).toBe(2);
    expect(pulled.log.map(({ author, source }) => [author, source])).toEqual([
      ['agent:1208', 'cli'],
      ['kevin', 'editor'],
    ]);

    // Starting from the old base, the agent's change to Kevin's chest is refused; its other edit, alone, applies.
    const mine = cave();
    mine.layers.decor!.tiles!['2,2'] = { asset: CHEST, facing: 'W' };
    const refused = await internal.request(agentUrl, json({ baseRev: 1, doc: mine }, auth('own')));
    expect(await refused.json()).toMatchObject({
      ok: false,
      conflicts: [expect.objectContaining({ unit: 'tile:decor:2,2', reason: 'creator_locked', by: 'kevin' })],
    });
    const next = structuredClone(pulled.head.doc);
    next.layers.floor!.tiles!['3,3'] = { asset: GROUND, facing: 'E' };
    const pushed = (await (await internal.request(agentUrl, json({ baseRev: 2, doc: next }, auth('own')))).json()) as {
      ok: boolean;
      head: { rev: number; doc: SceneDoc };
      revision: { author: string };
    };
    expect(pushed).toMatchObject({ ok: true, head: { rev: 3 }, revision: { author: 'agent:1300' } });
    expect(pushed.head.doc.layers.decor!.tiles!['2,2']).toEqual({ asset: CHEST, facing: 'N', lockedBy: 'creator' });

    // The push lists at once (#1212): the scene chips credit #1208, which started it, and #1300's review card finds rev 3.
    const listed = await app.request(`/api/v1/games/${ids.game}/editor/scenes`, { headers: asUser(ids.creator) });
    expect(((await listed.json()) as { scenes: unknown[] }).scenes).toEqual([
      expect.objectContaining({
        id: 'goblin-cave',
        rev: 3,
        author: 'agent:1300',
        ticket: '1208',
        agents: { '1208': 1, '1300': 3 },
      }),
    ]);

    // A seed never overwrites a store that exists.
    const seed = await internal.request(
      `${agentUrl}/seed`,
      json({ head: { rev: 0, doc: cave() }, log: [] }, auth('own')),
    );
    expect(((await seed.json()) as { head: { rev: number } }).head.rev).toBe(3);
  });

  it("refuses to start a shared scene from history that isn't this game's agents' own", async () => {
    const { root, game } = checkout();
    const deps = setup(root);
    const { app } = await makeApp(deps);
    // A scene file copied in from another game is not this game's scene: it neither opens nor lists.
    const stolen = { ...cave(), game: 'other-game', scene: 'stolen' };
    const first = commitScene({
      head: { rev: 0, doc: emptyScene('other-game', 'stolen', 'smallscaleint') },
      log: [],
      doc: stolen,
      baseRev: 0,
      author: 'agent:7',
      source: 'cli',
      label: '',
      now: new Date('2026-11-22T00:00:00Z'),
    });
    if (!first.ok || !first.revision) throw new Error('fixture');
    writeFileSync(join(game, 'scenes', 'stolen.scene.json'), JSON.stringify(first.head));
    writeFileSync(join(game, 'scenes', 'stolen.revs.jsonl'), `${JSON.stringify(first.revision)}\n`);
    const opened = await app.request(`/api/v1/games/${ids.game}/editor/scenes/stolen`, {
      headers: asUser(ids.creator),
    });
    expect(opened.status).toBe(404);
    const list = await app.request(`/api/v1/games/${ids.game}/editor/scenes`, { headers: asUser(ids.creator) });
    expect(((await list.json()) as { scenes: { id: string }[] }).scenes.map((scene) => scene.id)).toEqual([
      'goblin-cave',
    ]);

    // An agent's seed may carry only agents' revisions, in order: a revision it names as Kevin's would lock units
    // against every other agent, and only the API records Kevin's saves.
    const internal = agentApp(deps);
    const url = 'http://127.0.0.1/internal/jobs/by-ticket/1300/scenes/crypt';
    const seed = (log: SceneRevision[]) =>
      internal.request(
        `${url}/seed`,
        json({ head: { rev: log.length, doc: { ...cave(), scene: 'crypt' } }, log }, { authorization: 'Bearer own' }),
      );
    const revision = (rev: number, author: string): SceneRevision => ({
      rev,
      parentRev: rev - 1,
      baseRev: rev - 1,
      author,
      source: author === 'kevin' ? 'editor' : 'cli',
      label: '',
      createdAt: '2026-11-22T00:00:00.000Z',
      changes: [],
      docHash: 'a'.repeat(64),
    });
    expect((await seed([revision(1, 'agent:1208'), revision(2, 'kevin')])).status).toBe(400);
    expect((await seed([revision(2, 'agent:1208'), revision(1, 'agent:1208')])).status).toBe(400);
    expect((await internal.request(url, { headers: { authorization: 'Bearer own' } })).status).toBe(404);
    const ok = await seed([revision(1, 'agent:1208')]);
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { head: { rev: number } }).head.rev).toBe(1);
  });

  it('names the creator by a slug of their display name', () => {
    expect(creatorAuthor('Kevin')).toBe('kevin');
    expect(creatorAuthor('Ana María Ruiz')).toBe('ana-maria-ruiz');
    expect(creatorAuthor('42')).toBe('creator');
  });
});
