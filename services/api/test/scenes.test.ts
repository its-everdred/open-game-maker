import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AssetsLock, SceneDoc, SceneRevision } from '@ogm/contracts';
import { schema } from '@ogm/db';
import { commitScene, emptyScene } from '@ogm/design-log';
import { afterEach, describe, expect, it } from 'vitest';

import { createApp } from '../src/app/app.js';
import { agentSceneRoutes } from '../src/internal/agent-scenes.js';
import { creatorAuthor } from '../src/scenes/store.js';
import { modelUrls } from '../src/scenes/routes.js';
import { readSceneFiles } from '../src/scenery/source.js';
import { ids, insertJob } from './budget/fixture.js';
import { asUser, installUsers, makeApp, makeDeps, type TestUser } from './helpers.js';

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
      scenes: [{ scene: 'goblin-cave', rev: 1 }],
    });
    expect(await (await app.request(`${path}/goblin-cave?rev=1`, { headers })).json()).toEqual({
      head: { rev: 1, doc: cave() },
    });
    expect((await app.request(`${path}/goblin-cave?rev=2`, { headers })).status).toBe(409);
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
    expect(await (await app.request(path, { headers })).json()).toEqual({ scenes: [{ scene: 'goblin-cave', rev: 2 }] });
    expect(await (await app.request(`${path}/goblin-cave?rev=2`, { headers })).json()).toEqual({ head: next.head });
    expect(deps.db.select().from(schema.sceneHeads).all()).toEqual([]);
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
    const read = await app.request(`${path}/scenes/new-room?rev=${result.rev}`, { headers });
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
    expect(await result.json()).toEqual({ scenes: [{ scene: 'goblin-cave', rev: saved.rev }] });
    const read = await app.request(`${runtime}/goblin-cave?rev=${saved.rev}`, { headers });
    expect(await read.json()).toEqual({ head: { rev: saved.rev, doc: saved.doc } });
    expect((await app.request(`${runtime}/goblin-cave?rev=${opened.rev}`, { headers })).status).toBe(409);
    expect((await app.request(`${runtime}/missing?rev=1`, { headers })).status).toBe(404);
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
