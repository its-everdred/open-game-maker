import { realpath, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { buildDir, isComplete, resolveFile } from '@ogm/games-host/layout';

import type { AppDeps } from '../app/types.js';
import { ReleaseError } from './errors.js';

export async function requireReleaseArtifact(
  deps: AppDeps,
  build: { gameId: string; id: string; artifactPath: string },
): Promise<void> {
  let directory: string;
  try {
    directory = buildDir(deps.config.gamesRoot, build.gameId, build.id);
  } catch {
    throw new ReleaseError('artifact_missing', 409);
  }
  const entry = await resolveFile(directory, 'index.html');
  const entryIsFile = entry
    ? await stat(entry)
        .then((value) => value.isFile())
        .catch(() => false)
    : false;
  const actual = await realpath(directory).catch(() => '');
  const recorded = await realpath(build.artifactPath).catch(() => '');
  const root = await realpath(deps.config.gamesRoot).catch(() => '');
  if (
    !actual ||
    actual !== recorded ||
    dirname(dirname(actual)) !== root ||
    !(await isComplete(directory)) ||
    !entryIsFile
  )
    throw new ReleaseError('artifact_missing', 409);
}
