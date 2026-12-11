import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import { CommandError } from './command.js';

/** A repository-root game may opt into its own lockfile and build script. */
export function forkBuildRecipe(root: string, game: string): { packageManager: 'npm' } | null {
  if (resolve(root) !== resolve(game)) return null;
  const file = join(game, '.ogm-build.json');
  if (!existsSync(file)) return null;
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch {
    throw new CommandError('invalid .ogm-build.json');
  }
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => key !== 'version' && key !== 'packageManager') ||
    !('version' in value) ||
    value.version !== 1 ||
    !('packageManager' in value) ||
    value.packageManager !== 'npm'
  )
    throw new CommandError('unsupported .ogm-build.json recipe');
  if (!existsSync(join(game, 'package-lock.json'))) throw new CommandError('npm build recipe needs package-lock.json');
  return { packageManager: 'npm' };
}

/** Reject a build that substituted a link for the fresh output directory or one of its parents. */
export function assertForkBuildOutput(game: string, output: string): void {
  try {
    const path = relative(resolve(game), resolve(output));
    if (!path || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path)) throw new Error();
    if (!lstatSync(output).isDirectory() || realpathSync(output) !== resolve(realpathSync(game), path))
      throw new Error();
  } catch {
    throw new CommandError('fork build output must be a real directory inside its workspace');
  }
}
