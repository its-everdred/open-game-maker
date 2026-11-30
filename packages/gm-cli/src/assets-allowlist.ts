import { randomUUID } from 'node:crypto';
import {
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { AssetAllowlist, serializeAssetAllowlist, type AssetAllowlist as List } from '@ogm/contracts';

import { CommandError, UsageError } from './command.js';
import { gameDir, workspaceRoot } from './outbox.js';

export function allowlistPath(cwd: string): string {
  const root = workspaceRoot(cwd);
  const game = gameDir(cwd, root);
  if (!existsSync(join(game, 'gm.manifest.json'))) {
    throw new UsageError('not inside a game workspace', 'run gm from a game folder');
  }
  const slug = basename(game);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) {
    throw new UsageError('invalid game folder name', 'use a game folder named with its slug');
  }
  const file = join(root, 'docs', slug, 'assets.allow.json');
  for (const path of [join(root, 'docs'), join(root, 'docs', slug), file]) {
    try {
      if (lstatSync(path).isSymbolicLink()) throw new CommandError(`asset allowlist path is a symbolic link: ${path}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  return file;
}

export function readAllowlist(file: string): List {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { version: 1, assets: [] };
    throw error;
  }
  try {
    return AssetAllowlist.parse(JSON.parse(text));
  } catch {
    throw new CommandError(`invalid asset allowlist: ${file}`);
  }
}

export function writeAllowlist(file: string, list: List): void {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = join(dirname(file), `.assets.allow.${randomUUID()}.tmp`);
  try {
    writeFileSync(temporary, serializeAssetAllowlist(list), { flag: 'wx' });
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** Refuse concurrent writers rather than silently losing a selection. */
export function withAllowlistLock<T>(file: string, work: () => T): T {
  mkdirSync(dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  let handle: number;
  try {
    handle = openSync(lock, 'wx');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new CommandError(`another write holds ${lock}; retry, or remove it if no gm assets allow is running`);
    }
    throw error;
  }
  try {
    closeSync(handle);
    return work();
  } finally {
    rmSync(lock, { force: true });
  }
}
