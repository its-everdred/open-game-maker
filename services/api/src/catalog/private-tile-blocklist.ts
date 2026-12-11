import { lstat, mkdir, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

/** Register a restricted derivative before its bytes are written or returned. Markers are never pruned. */
export async function blockPrivateTile(blocklistFile: string | undefined, digest: string): Promise<void> {
  if (!blocklistFile || !/^[a-f0-9]{64}$/.test(digest)) throw new Error('private thumbnail blocklist unavailable');
  const parent = await realpath(dirname(blocklistFile));
  const name = basename(blocklistFile);
  const required = join(parent, `${name}.catalogue.required`);
  await writeFile(required, '', { flag: 'wx', mode: 0o600 }).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EEXIST') throw error;
  });
  const sentinel = await lstat(required);
  if (!sentinel.isFile() || sentinel.isSymbolicLink()) throw new Error('unsafe private thumbnail sentinel');
  const directory = join(parent, `${name}.catalogue.d`);
  await mkdir(directory, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EEXIST') throw error;
  });
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink() || (await realpath(directory)) !== directory)
    throw new Error('unsafe private thumbnail blocklist');
  const marker = join(directory, digest);
  await writeFile(marker, '', { flag: 'wx', mode: 0o600 }).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EEXIST') throw error;
  });
  const entry = await lstat(marker);
  if (!entry.isFile() || entry.isSymbolicLink()) throw new Error('unsafe private thumbnail marker');
}
