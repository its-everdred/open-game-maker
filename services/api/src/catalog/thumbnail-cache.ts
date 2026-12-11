import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
type Thumbnail = { digest: string; bytes: Buffer; persisted: boolean };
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
async function cacheDirectory(root: string): Promise<string> {
  const base = await realpath(root);
  let directory = base;
  for (const part of ['private', 'catalogue-thumbnails']) {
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
export async function optimizedThumbnail(root: string, source: string | Buffer): Promise<Thumbnail> {
  const identity = Buffer.isBuffer(source)
    ? hash(source)
    : await stat(source).then((info) => [source, info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join('\0'));
  const key = hash(`webp-256-v1\0${identity}`);
  const directory = await cacheDirectory(root).catch(() => undefined);
  const existing = directory ? await cached(directory, key) : undefined;
  if (existing) return existing;
  const pendingKey = `${directory ?? root}\0${key}`;
  const previous = pending.get(pendingKey);
  if (previous) return previous;
  const task = withSlot(async () => {
    const again = directory ? await cached(directory, key) : undefined;
    if (again) return again;
    const bytes = await sharp(source, { limitInputPixels: 100_000_000 })
      .rotate()
      .resize(256, 256, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    const digest = hash(bytes);
    let persisted = false;
    if (directory) {
      try {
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
