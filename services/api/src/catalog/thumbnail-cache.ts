import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, opendir, readFile, realpath, rename, stat, statfs, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { blockPrivateTile } from './private-tile-blocklist.js';

const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
type Thumbnail = { digest: string; bytes: Buffer; persisted: boolean };
export type ThumbnailSource = string | Buffer | { identity: string; load(): Promise<Buffer> };
const pending = new Map<string, Promise<Thumbnail>>();
let active = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(work: () => Promise<T>): Promise<T> {
  if (active < 2) active++;
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

/** Refuse symlinked cache directories: derivatives contain private paid-pack previews. */
async function cacheDirectory(root: string, restricted: boolean): Promise<string> {
  const base = await realpath(root);
  let directory = base;
  for (const part of ['private', 'catalogue-thumbnails', restricted ? 'restricted' : 'ordinary']) {
    directory = join(directory, part);
    await mkdir(directory, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
    });
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink() || (await realpath(directory)) !== directory)
      throw new Error('unsafe thumbnail cache directory');
  }
  return directory;
}

async function atomicWrite(path: string, bytes: string | Buffer): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}

async function cached(directory: string, key: string): Promise<Thumbnail | undefined> {
  try {
    const pointer = join(directory, `${key}.ref`);
    if (!(await lstat(pointer)).isFile() || (await lstat(pointer)).isSymbolicLink()) return;
    const digest = (await readFile(pointer, 'utf8')).trim();
    if (!/^[a-f0-9]{64}$/.test(digest)) return;
    const path = join(directory, `${digest}.webp`);
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink()) return;
    const bytes = await readFile(path);
    return hash(bytes) === digest ? { digest, bytes, persisted: true } : undefined;
  } catch {
    return;
  }
}

/** Persist each derivative once; the URL digest names the actual output bytes, not a mutable source path. */
export async function optimizedThumbnail(
  root: string,
  source: ThumbnailSource,
  options: {
    pixel?: boolean;
    restricted?: boolean;
    blocklistFile?: string;
    verify?: (digest: string) => Promise<boolean>;
  } = {},
): Promise<Thumbnail> {
  const { pixel = false, restricted = false, blocklistFile, verify } = options;
  if (restricted && (!blocklistFile || !verify)) throw new Error('private thumbnail blocklist unavailable');
  const register = async (digest: string) => {
    if (!restricted) return;
    await blockPrivateTile(blocklistFile, digest);
    if (!(await verify!(digest))) throw new Error('private thumbnail not protected by commit service');
  };
  const identity = Buffer.isBuffer(source)
    ? hash(source)
    : typeof source === 'string'
      ? await stat(source).then((info) =>
          [source, info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join('\0'),
        )
      : source.identity;
  const key = hash(`webp-256-v2\0${pixel}\0${identity}`);
  const directory = await cacheDirectory(root, restricted).catch(() => undefined);
  const existing = directory ? await cached(directory, key) : undefined;
  if (existing) {
    await register(existing.digest);
    return existing;
  }
  const pendingKey = `${directory ?? root}\0${key}\0${restricted}\0${blocklistFile ?? ''}`;
  const previous = pending.get(pendingKey);
  if (previous) {
    const tile = await previous;
    await register(tile.digest);
    return tile;
  }
  const task = withSlot(async () => {
    const again = directory ? await cached(directory, key) : undefined;
    if (again) {
      await register(again.digest);
      return again;
    }
    const input = typeof source === 'object' && !Buffer.isBuffer(source) ? await source.load() : source;
    const bytes = await sharp(input, { animated: true, limitInputPixels: 100_000_000 })
      .rotate()
      .resize(256, 256, { fit: 'inside', withoutEnlargement: true, kernel: pixel ? 'nearest' : 'lanczos3' })
      .webp(pixel ? { lossless: true } : { quality: 78 })
      .toBuffer();
    const digest = hash(bytes);
    await register(digest);
    let persisted = false;
    if (directory) {
      try {
        const space = await statfs(directory);
        if (space.bavail * space.bsize < 1024 ** 3 + bytes.length * 2) throw new Error('thumbnail disk reserve');
        await atomicWrite(join(directory, `${digest}.webp`), bytes);
        await atomicWrite(join(directory, `${key}.ref`), digest);
        persisted = true;
      } catch {
        // A read-only or full cache must not make the catalogue unusable.
      }
    }
    return { digest, bytes, persisted };
  });
  pending.set(pendingKey, task);
  try {
    return await task;
  } finally {
    pending.delete(pendingKey);
  }
}

/** Include pointers and older derivatives when reporting the host's cache footprint. */
export async function thumbnailCacheInventory(root: string) {
  let files = 0;
  let logicalBytes = 0;
  let allocatedBytes = 0;
  for (const restricted of [false, true]) {
    const directory = await cacheDirectory(root, restricted).catch(() => undefined);
    if (!directory) continue;
    for await (const entry of await opendir(directory)) {
      if (!entry.isFile()) continue;
      const info = await lstat(join(directory, entry.name));
      if (!info.isFile() || info.isSymbolicLink()) continue;
      files++;
      logicalBytes += info.size;
      allocatedBytes += info.blocks * 512;
    }
  }
  return { files, logicalBytes, allocatedBytes };
}
