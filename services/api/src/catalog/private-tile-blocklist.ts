import { constants } from 'node:fs';
import { lstat, mkdir, open, opendir, realpath, stat, statfs, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

/** Initial setup only. Refuse any existing registry so recovery never discards old hashes. */
export async function initializePrivateTileRegistry(blocklistFile: string): Promise<void> {
  const parent = await realpath(dirname(blocklistFile));
  const base = join(parent, basename(blocklistFile));
  if (!(await stat(base)).isFile()) throw new Error('blocklist file unavailable');
  const paths = [`${base}.catalogue.d`, `${base}.catalogue.log`, `${base}.catalogue.required`];
  for (const path of paths) {
    const existing = await lstat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    if (existing) throw new Error('private thumbnail registry already exists or needs recovery');
  }
  await mkdir(paths[0]!, { mode: 0o700 });
  await writeFile(paths[1]!, '', { flag: 'wx', mode: 0o600 });
  await writeFile(paths[2]!, '', { flag: 'wx', mode: 0o600 });
}

/** Register a restricted derivative before its bytes are written or returned. Markers are never pruned. */
export async function blockPrivateTile(blocklistFile: string | undefined, digest: string): Promise<void> {
  if (!blocklistFile || !/^[a-f0-9]{64}$/.test(digest)) throw new Error('private thumbnail blocklist unavailable');
  const parent = await realpath(dirname(blocklistFile));
  const requireSpace = async () => {
    const space = await statfs(parent);
    if (space.bavail * space.bsize < 1024 ** 3 || (space.files > 0 && space.ffree < 1024))
      throw new Error('private thumbnail registry disk reserve');
  };
  const name = basename(blocklistFile);
  const required = join(parent, `${name}.catalogue.required`);
  const sentinel = await lstat(required);
  if (!sentinel.isFile() || sentinel.isSymbolicLink()) throw new Error('unsafe private thumbnail sentinel');
  const directory = join(parent, `${name}.catalogue.d`);
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink() || (await realpath(directory)) !== directory)
    throw new Error('unsafe private thumbnail blocklist');
  const marker = join(directory, digest);
  const prior = await lstat(marker).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!prior) {
    await requireSpace();
    const journal = await open(
      `${join(parent, name)}.catalogue.log`,
      constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW,
      0o600,
    );
    try {
      if (!(await journal.stat()).isFile()) throw new Error('unsafe private thumbnail journal');
      await journal.writeFile(`${digest}\n`);
      await journal.sync();
    } finally {
      await journal.close();
    }
    await writeFile(marker, '', { flag: 'wx', mode: 0o600 }).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
    });
  }
  const entry = await lstat(marker);
  if (!entry.isFile() || entry.isSymbolicLink()) throw new Error('unsafe private thumbnail marker');
}

export async function privateTileRegistryInventory(blocklistFile?: string) {
  let files = 0;
  let allocatedBytes = 0;
  if (!blocklistFile) return { files, allocatedBytes };
  const directory = `${blocklistFile}.catalogue.d`;
  try {
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('unsafe private thumbnail blocklist');
    allocatedBytes += info.blocks * 512;
    for await (const entry of await opendir(directory)) {
      if (!entry.isFile() || !/^[a-f0-9]{64}$/.test(entry.name)) continue;
      const marker = await lstat(join(directory, entry.name));
      if (!marker.isFile() || marker.isSymbolicLink()) continue;
      files++;
      allocatedBytes += marker.blocks * 512;
    }
    for (const suffix of ['.catalogue.log', '.catalogue.required']) {
      const metadata = await lstat(`${blocklistFile}${suffix}`).catch(() => undefined);
      if (metadata?.isFile() && !metadata.isSymbolicLink()) allocatedBytes += metadata.blocks * 512;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return { files, allocatedBytes };
}
