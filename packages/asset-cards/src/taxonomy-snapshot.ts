import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { atlasDatabasePath } from './atlas.js';

/** Fingerprint the non-card inputs used when the catalogue synthesizes file-only assets. */
export async function libraryFileFingerprint(root: string): Promise<string> {
  const hash = createHash('sha256');
  const raw = JSON.parse(await readFile(join(root, 'catalog.json'), 'utf8')) as {
    packs: Array<{ id?: unknown; version?: unknown }>;
  };
  if (!Array.isArray(raw.packs)) throw new Error('Invalid catalogue packs');
  const readInfo = async (path: string) => {
    try {
      return await lstat(path);
    } catch (error) {
      if (!['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
      return undefined;
    }
  };
  const record = (path: string, info: Awaited<ReturnType<typeof readInfo>>) => {
    hash.update(
      info
        ? `${relative(root, path)}\0${info.ino}\0${info.mode}\0${info.size}\0${info.mtimeMs}\0${info.ctimeMs}\n`
        : `${relative(root, path)}\0missing\n`,
    );
  };
  const mark = async (path: string) => {
    const info = await readInfo(path);
    record(path, info);
    return info;
  };
  const walk = async (directory: string, known?: Awaited<ReturnType<typeof readInfo>>): Promise<void> => {
    const info = known ?? (await mark(directory));
    if (!info?.isDirectory() || info.isSymbolicLink()) return;
    const entries = (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
    for (let at = 0; at < entries.length; at += 64) {
      const batch = entries.slice(at, at + 64);
      const paths = batch.map((entry) => join(directory, entry.name));
      const stats = await Promise.all(paths.map(readInfo));
      paths.forEach((path, index) => record(path, stats[index]));
      for (let index = 0; index < batch.length; index++) {
        if (batch[index]!.isDirectory() && stats[index]) await walk(paths[index]!, stats[index]);
      }
    }
  };
  const packs = raw.packs
    .filter(
      (pack): pack is { id: string; version: string } =>
        typeof pack.id === 'string' &&
        /^[a-z0-9][a-z0-9-]*$/u.test(pack.id) &&
        typeof pack.version === 'string' &&
        /^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(pack.version),
    )
    .sort((a, b) => a.id.localeCompare(b.id) || a.version.localeCompare(b.version));
  for (const pack of packs) {
    const packRoot = join(root, 'packs', pack.id);
    const packInfo = await mark(packRoot);
    if (!packInfo?.isDirectory() || packInfo.isSymbolicLink()) continue;
    await mark(join(packRoot, 'pack.json'));
    const versionRoot = join(packRoot, pack.version);
    const versionInfo = await mark(versionRoot);
    if (versionInfo?.isDirectory() && !versionInfo.isSymbolicLink()) await walk(join(versionRoot, 'extracted'));
  }
  const atlas = atlasDatabasePath(root);
  await mark(atlas);
  await mark(`${atlas}-wal`);
  return hash.digest('hex');
}
