import { stat } from 'node:fs/promises';
import { schema } from '@ogm/db';
import { buildDir, isComplete, resolveFile } from '@ogm/games-host/layout';
import { and, eq } from 'drizzle-orm';

import type { AppDeps } from '../app/types.js';
import { currentPublishedBuild } from '../artifacts/published.js';
import type { MediaFile } from '../catalog/byte-range.js';

/** Locate a first tested main-build trailer before release; callers must authorize the viewer separately. */
export async function mainTrailer(deps: AppDeps, gameId: string): Promise<{ url: string; file: MediaFile } | null> {
  if (currentPublishedBuild(deps, gameId)) return null;
  const build = deps.db
    .select({ id: schema.builds.id })
    .from(schema.branches)
    .innerJoin(schema.builds, eq(schema.builds.id, schema.branches.latestBuildId))
    .where(
      and(
        eq(schema.branches.gameId, gameId),
        eq(schema.branches.name, 'main'),
        eq(schema.builds.gameId, gameId),
        eq(schema.builds.status, 'tested'),
        eq(schema.builds.artifact, 'present'),
      ),
    )
    .get();
  if (!build) return null;
  try {
    const directory = buildDir(deps.config.gamesRoot, gameId, build.id);
    if (!(await isComplete(directory))) return null;
    const path = await resolveFile(directory, 'media/trailer-landscape.mp4');
    if (!path) return null;
    const info = await stat(path);
    if (!info.isFile()) return null;
    return {
      url: `/api/v1/artifacts/media/d/${encodeURIComponent(gameId)}/${encodeURIComponent(build.id)}/media/trailer-landscape.mp4`,
      file: { path, bytes: info.size, mime: 'video/mp4' },
    };
  } catch {
    return null;
  }
}
