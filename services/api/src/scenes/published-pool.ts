import { lstat, open, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { ScenePoolSchema, type SceneHead } from '@ogm/contracts';
import { schema } from '@ogm/db';
import { buildDir, isComplete, resolveFile } from '@ogm/games-host/layout';
import { and, eq } from 'drizzle-orm';

import { HttpError } from '../app/errors.js';
import type { AppDeps } from '../app/types.js';
import { currentPublishedBuild, recentlySupersededBuild } from '../artifacts/published.js';
import { inspectGrant } from '../artifacts/grants.js';
import type { GameRow } from '../games/games.js';
import { findGameBySlugOrId } from '../games/slug.js';

const MAX_POOL_BYTES = 2 * 1024 * 1024;
const MAX_CACHED_POOLS = 16;
type CachedPool = { path: string; size: number; modified: number; changed: number; scenes: SceneHead[] };
const caches = new WeakMap<AppDeps, Map<string, CachedPool>>();

/** A fork's initial build may be an alias of its source release's artifact. */
async function artifactOwners(deps: AppDeps, game: GameRow, directory: string): Promise<Set<string>> {
  const owners = new Set([game.id]);
  let current = game;
  const actual = await realpath(directory);
  while (current.forkedFromGameId && current.forkedFromReleaseId && !owners.has(current.forkedFromGameId)) {
    const release = deps.db
      .select()
      .from(schema.releases)
      .where(
        and(eq(schema.releases.id, current.forkedFromReleaseId), eq(schema.releases.gameId, current.forkedFromGameId)),
      )
      .get();
    const build =
      release &&
      deps.db
        .select()
        .from(schema.builds)
        .where(and(eq(schema.builds.id, release.buildId), eq(schema.builds.gameId, current.forkedFromGameId)))
        .get();
    if (!build || (await realpath(build.artifactPath).catch(() => '')) !== actual) break;
    const parent = deps.db.select().from(schema.games).where(eq(schema.games.id, current.forkedFromGameId)).get();
    if (!parent) break;
    owners.add(parent.id);
    current = parent;
  }
  return owners;
}

/** Published builds opt scenes in by including an immutable snapshot in their artifact. */
export async function publishedScenePool(
  deps: AppDeps,
  game: GameRow,
  build: string | undefined,
  userId: string,
  token?: string,
): Promise<SceneHead[]> {
  if (!build) throw new HttpError(404, 'build_not_found');
  if (currentPublishedBuild(deps, game.id) !== build) {
    const grant = token ? await inspectGrant(deps, token, game.id, build) : undefined;
    if (
      !grant?.allowed ||
      grant.kind !== 'player' ||
      grant.userId !== userId ||
      !recentlySupersededBuild(deps, game.id, build)
    )
      throw new HttpError(404, 'build_not_found');
  }
  let directory: string;
  try {
    directory = buildDir(deps.config.gamesRoot, game.id, build);
  } catch {
    throw new HttpError(404, 'build_not_found');
  }
  if (!(await isComplete(directory))) throw new HttpError(503, 'scene_source_unavailable');
  try {
    await lstat(join(directory, 'scene-pool.v1.json'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new HttpError(503, 'scene_source_unavailable');
  }
  const path = await resolveFile(directory, 'scene-pool.v1.json');
  if (!path) throw new HttpError(503, 'scene_source_unavailable');
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size > MAX_POOL_BYTES) throw new Error('invalid scene pool file');
    const owners = await artifactOwners(deps, game, directory);
    let cache = caches.get(deps);
    if (!cache) caches.set(deps, (cache = new Map()));
    const key = `${game.id}\n${game.slug}\n${build}\n${[...owners].join(',')}`;
    const cached = cache.get(key);
    if (
      cached &&
      cached.path === path &&
      cached.size === info.size &&
      cached.modified === info.mtimeMs &&
      cached.changed === info.ctimeMs
    ) {
      cache.delete(key);
      cache.set(key, cached);
      return cached.scenes;
    }
    const handle = await open(path, 'r');
    const bytes = Buffer.alloc(MAX_POOL_BYTES + 1);
    let length = 0;
    try {
      while (length < bytes.length) {
        const read = await handle.read(bytes, length, bytes.length - length, length);
        if (!read.bytesRead) break;
        length += read.bytesRead;
      }
    } finally {
      await handle.close();
    }
    if (length > MAX_POOL_BYTES) throw new Error('scene pool too large');
    const pool = ScenePoolSchema.parse(JSON.parse(bytes.subarray(0, length).toString('utf8')));
    const seen = new Set<string>();
    for (const { rev, doc } of pool.scenes) {
      const owner = findGameBySlugOrId(deps.db, doc.game);
      if (rev < 1 || !game.slug || !owner || !owners.has(owner.id) || seen.has(doc.scene))
        throw new Error('invalid scene pool');
      seen.add(doc.scene);
    }
    const scenes = pool.scenes;
    cache.set(key, { path, size: info.size, modified: info.mtimeMs, changed: info.ctimeMs, scenes });
    if (cache.size > MAX_CACHED_POOLS) cache.delete(cache.keys().next().value!);
    return scenes;
  } catch {
    throw new HttpError(503, 'scene_source_unavailable');
  }
}
