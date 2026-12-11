import { createHash } from 'node:crypto';
import type { Stats } from 'node:fs';
import { lstat, readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { cardFiles, INDEX_PATH } from '@ogm/asset-cards';

async function scanCardState(root: string, includeIndex: boolean, fingerprintIndex: boolean) {
  const indexPath = join(root, INDEX_PATH);
  const files = [...(includeIndex || fingerprintIndex ? [indexPath] : []), ...(await cardFiles(root))];
  const hash = createHash('sha256');
  const fingerprint = fingerprintIndex ? createHash('sha256') : undefined;
  let indexStat: Stats | undefined;
  // Directory metadata catches files created and removed during a load, even
  // when the set of card paths is identical at both ends of the load.
  async function directory(path: string, recurse: boolean): Promise<void> {
    const info = await lstat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined;
      throw error;
    });
    hash.update(`${relative(root, path)}\0${info?.ino ?? 'missing'}\0${info?.ctimeMs ?? 0}\n`);
    if (!recurse || !info?.isDirectory() || info.isSymbolicLink()) return;
    const entries = await readdir(path, { withFileTypes: true });
    for (const entry of entries.filter((entry) => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
      await directory(join(path, entry.name), true);
    }
  }
  await directory(root, false);
  for (const top of ['packs', 'inspiration', 'sets']) {
    const path = join(root, top);
    await directory(path, false);
    const ids = await readdir(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return [];
      throw error;
    });
    for (const id of ids.sort()) {
      await directory(join(path, id), false);
      await directory(join(path, id, 'cards'), true);
    }
  }
  for (let offset = 0; offset < files.length; offset += 32) {
    const slice = files.slice(offset, offset + 32);
    const values = await Promise.all(
      slice.map((file) =>
        stat(file).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return undefined;
          throw error;
        }),
      ),
    );
    for (let at = 0; at < slice.length; at++) {
      const value = values[at];
      const path = slice[at]!;
      if (path === indexPath) indexStat = value;
      if (includeIndex || path !== indexPath)
        hash.update(
          `${relative(root, path)}\0${value?.ino ?? 'missing'}\0${value?.ctimeMs ?? 0}\0${value?.size ?? 0}\n`,
        );
      fingerprint?.update(
        `${relative(root, path)}\0${value?.ino ?? 'missing'}\0${value?.mtimeMs ?? 0}\0${value?.ctimeMs ?? 0}\0${value?.size ?? 0}\n`,
      );
    }
  }
  return { state: hash.digest('hex'), fingerprint: fingerprint?.digest('hex'), indexStat };
}

export async function cardState(root: string, includeIndex = true): Promise<string> {
  return (await scanCardState(root, includeIndex, false)).state;
}

/** Capture card inputs and the index fingerprint in one metadata pass. */
export async function cardIndexSnapshot(root: string) {
  const result = await scanCardState(root, false, true);
  return { ...result, fingerprint: result.fingerprint! };
}
