import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { promisify } from 'node:util';

import { CARD_INDEX_VERSION, INDEX_PATH, loadIndex, type CardIndex } from '@ogm/asset-cards';

const exec = promisify(execFile);
const tops = ['packs', 'inspiration', 'sets'];
type Signature = { dev: number; ino: number; size: number; mtimeMs: number; ctimeMs: number };
type Cache = { version: 1; signature: Signature; ids: string[]; index: CardIndex };

function signature(file: Signature): Signature {
  return { dev: file.dev, ino: file.ino, size: file.size, mtimeMs: file.mtimeMs, ctimeMs: file.ctimeMs };
}

function sameSignature(a: Signature, b: Signature): boolean {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
}

async function entries(path: string): Promise<string[]> {
  try {
    return await readdir(path);
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return [];
    throw error;
  }
}

async function maybeLstat(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null;
    throw error;
  }
}

/** Reproduce the global index's file-set and mtime checks without transferring every stat through Node. */
async function fresh(root: string, inputs: readonly string[], built: number): Promise<boolean> {
  root = resolve(root);
  const files: string[] = [];
  const dirs: string[] = [];
  for (const top of tops) {
    const ids = await entries(join(root, top));
    for (let at = 0; at < ids.length; at += 32) {
      const packs = await Promise.all(
        ids.slice(at, at + 32).map(async (id) => {
          const base = join(root, top, id);
          const collectionPath = join(base, 'collection.card.json');
          const cards = join(base, 'cards');
          const [collectionStat, ignoreStat, cardsStat] = await Promise.all([
            maybeLstat(collectionPath),
            maybeLstat(join(cards, '.indexignore')),
            maybeLstat(cards),
          ]);
          const collection = collectionStat ? collectionPath : null;
          const stale = !!(
            (collectionStat && (!collectionStat.isFile() || collectionStat.mtimeMs > built)) ||
            (cardsStat && (!cardsStat.isDirectory() || cardsStat.mtimeMs > built))
          );
          return { collection, cards: cardsStat && !ignoreStat ? cards : null, stale };
        }),
      );
      for (const pack of packs) {
        if (pack.stale) return false;
        if (pack.collection) files.push(pack.collection);
        if (pack.cards) dirs.push(pack.cards);
      }
    }
  }
  if (dirs.length) {
    // Symlinks and non-GNU find fall back to loadIndex rather than weakening its freshness check.
    const result = await exec(
      '/usr/bin/find',
      [
        ...dirs,
        '-name',
        '*.card.json',
        '(',
        '-type',
        'f',
        '-o',
        '-type',
        'l',
        ')',
        '-printf',
        '%p\\0',
        '(',
        '-type',
        'l',
        '-o',
        '-newermt',
        new Date(built).toISOString(),
        ')',
        '-printf',
        '\\0',
      ],
      {
        encoding: 'buffer',
        maxBuffer: 256 * 1024 * 1024,
        timeout: 60_000,
      },
    );
    const fields = result.stdout.toString('utf8').split('\0');
    fields.pop();
    if (fields.some((field) => field.length === 0)) return false;
    for (const file of fields) files.push(file);
  }
  const expected = new Set(inputs);
  if (expected.size !== inputs.length || files.length !== inputs.length) return false;
  const prefix = root.endsWith(sep) ? root : `${root}${sep}`;
  for (const file of files) {
    if (!file.startsWith(prefix) || !expected.delete(file.slice(prefix.length))) return false;
  }
  return expected.size === 0;
}

function cacheFile(root: string, scope: string, cacheRoot: string): string {
  const key = createHash('sha256')
    .update(JSON.stringify([root, scope]))
    .digest('hex');
  return join(cacheRoot, `${key}.json`);
}

/** Return a cached subset only after the authoritative index and all of its inputs are proven fresh. */
export async function tryLoadPublishIndex(
  root: string,
  ids: readonly string[],
  cacheRoot: string,
  scope: string,
): Promise<CardIndex | null> {
  const cachePath = cacheFile(root, scope, cacheRoot);
  const indexPath = join(root, INDEX_PATH);
  try {
    const before = signature(await stat(indexPath));
    const cache = JSON.parse(await readFile(cachePath, 'utf8')) as Cache;
    if (
      cache.version === 1 &&
      Array.isArray(cache.ids) &&
      JSON.stringify(cache.ids) === JSON.stringify([...new Set(ids)].sort()) &&
      sameSignature(before, cache.signature) &&
      cache.index.version === CARD_INDEX_VERSION &&
      Array.isArray(cache.index.cards) &&
      Array.isArray(cache.index.inputs) &&
      Array.isArray(cache.index.soundSets) &&
      Array.isArray(cache.index.errors) &&
      !!cache.index.collections &&
      typeof cache.index.collections === 'object' &&
      (await fresh(root, cache.index.inputs, before.mtimeMs)) &&
      sameSignature(before, signature(await stat(indexPath)))
    ) {
      return cache.index;
    }
  } catch {
    // Missing, invalid, or unreadable cache is never authority to publish.
  }
  return null;
}

/** Cache only locked cards, preserving the authoritative index's duplicate order and collections. */
export async function loadPublishIndex(
  root: string,
  ids: readonly string[],
  cacheRoot: string | null,
  scope: string,
): Promise<CardIndex> {
  if (!cacheRoot) return loadIndex(root);
  const cached = await tryLoadPublishIndex(root, ids, cacheRoot, scope);
  if (cached) return cached;
  const selected = [...new Set(ids)].sort();
  const cachePath = cacheFile(root, scope, cacheRoot);
  const indexPath = join(root, INDEX_PATH);
  const before = await stat(indexPath)
    .then(signature)
    .catch(() => null);
  const index = await loadIndex(root);
  try {
    const after = signature(await stat(indexPath));
    if (before && sameSignature(before, after) && index.inputs && (await fresh(root, index.inputs, after.mtimeMs))) {
      const wanted = new Set(selected);
      const cached: Cache = {
        version: 1,
        signature: after,
        ids: selected,
        index: { ...index, cards: index.cards.filter((card) => wanted.has(card.id)) },
      };
      await mkdir(cacheRoot, { recursive: true });
      const temporary = `${cachePath}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(cached), { flag: 'wx', mode: 0o600 });
        await rename(temporary, cachePath);
      } finally {
        await unlink(temporary).catch(() => undefined);
      }
    }
  } catch {
    // Cache failures affect performance only; the verified full index remains authoritative.
  }
  return index;
}
