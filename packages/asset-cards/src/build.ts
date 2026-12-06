import { mkdir, readFile, readdir, rename, stat, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join, relative } from 'node:path';
import process from 'node:process';

import { validateCard, type AssetCard } from '@ogm/contracts';

import { readIndexJson, writeIndexJson } from './index-json.js';
import { writeIdIndex } from './id-index.js';
import { CARD_INDEX_VERSION, INDEX_PATH } from './index-constants.js';
import { newerEquivalent } from './index-equivalent.js';
import { lockIndex } from './index-lock.js';
import { resolve } from './resolve.js';
import { SoundSetCardSchema, type SoundSetCard } from './sound-set.js';
import type { CardIndex, IndexError, ResolvedCard } from './types.js';

export { CARD_INDEX_VERSION, INDEX_PATH } from './index-constants.js';
const TOPS = ['packs', 'inspiration', 'sets'];
const INDEX_IGNORE = '.indexignore';
const PACK_ID = /^[a-z0-9][a-z0-9-]*$/;

async function entries(dir: string): Promise<string[]> {
  try {
    return await readdir(dir);
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return [];
    throw error;
  }
}

async function cardFilesFor(root: string, top: string, id: string): Promise<string[]> {
  const files: string[] = [];
  const base = join(root, top, id);
  if ((await entries(base)).includes('collection.card.json')) files.push(join(base, 'collection.card.json'));
  if ((await entries(join(base, 'cards'))).includes(INDEX_IGNORE)) return files;
  let nested: string[];
  try {
    nested = await readdir(join(base, 'cards'), { recursive: true });
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return files;
    throw error;
  }
  for (const file of nested.filter((name) => name.endsWith('.card.json')).sort()) {
    files.push(join(base, 'cards', file));
  }
  return files;
}

/** Card files: `<top>/<id>/collection.card.json` and `<top>/<id>/cards/**\/*.card.json`; extracted trees are never walked. */
export async function* cardFileGroups(root: string): AsyncGenerator<string[]> {
  for (const top of TOPS) {
    const ids = (await entries(join(root, top))).sort();
    for (let at = 0; at < ids.length; at += 32) {
      const groups = await Promise.all(ids.slice(at, at + 32).map((id) => cardFilesFor(root, top, id)));
      for (const group of groups) yield group;
    }
  }
}

export async function cardFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  for await (const group of cardFileGroups(root)) files.push(...group);
  return files;
}

async function* readCardFiles(files: readonly string[]): AsyncGenerator<{ file: string; contents: string }> {
  for (let at = 0; at < files.length; at += 32) {
    const group = files.slice(at, at + 32);
    const contents = await Promise.all(group.map((file) => readFile(file, 'utf8')));
    for (let position = 0; position < group.length; position++)
      yield { file: group[position]!, contents: contents[position]! };
  }
}

async function buildFromFiles(root: string, files: readonly string[]): Promise<CardIndex> {
  const errors: IndexError[] = [];
  const valid: AssetCard[] = [];
  const soundSets: SoundSetCard[] = [];
  const roots = new WeakMap<AssetCard, string>();
  for await (const { file, contents } of readCardFiles(files)) {
    const path = relative(root, file);
    let doc: unknown;
    try {
      doc = JSON.parse(contents);
    } catch (error) {
      errors.push({ path, errors: [`unreadable JSON: ${error instanceof Error ? error.message : String(error)}`] });
      continue;
    }
    if (typeof doc === 'object' && doc !== null && 'schema' in doc && doc.schema === 'ogm.sound-set-card/1.0') {
      const result = SoundSetCardSchema.safeParse(doc);
      if (result.success) soundSets.push(result.data);
      else
        errors.push({
          path,
          errors: result.error.issues.map((issue) => `${issue.path.join('/') || '/'} ${issue.message}`),
        });
      continue;
    }
    const result = validateCard(doc);
    if (result.ok) {
      valid.push(result.card);
      roots.set(result.card, path.split(/[\\/]/).slice(0, 2).join('/'));
    } else errors.push({ path, errors: result.errors });
  }

  const { cards, collections, vocab } = await resolveIndexCards(valid, roots, errors);
  return {
    version: CARD_INDEX_VERSION,
    built: new Date().toISOString(),
    vocab,
    cards,
    collections,
    soundSets,
    errors,
    inputs: files.map((file) => relative(root, file)),
  };
}

/** Resolve validated cards in batches so a large rebuild does not monopolize the API. */
export async function resolveIndexCards(valid: AssetCard[], roots: WeakMap<AssetCard, string>, errors: IndexError[]) {
  const raw: Record<string, AssetCard> = {};
  let processed = 0;
  let vocab = '';
  for (const card of valid) {
    if (++processed % 128 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
    if (card.card_type === 'collection') raw[card.id] = card;
    if (card.vocab > vocab) vocab = card.vocab;
  }

  const cards: ResolvedCard[] = [];
  const collections: Record<string, ResolvedCard> = {};
  for (const card of valid) {
    if (++processed % 128 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
    let resolved: ResolvedCard;
    try {
      resolved = { ...resolve(card, raw), library_root: roots.get(card) };
    } catch (error) {
      errors.push({ path: card.id, errors: [error instanceof Error ? error.message : String(error)] });
      continue;
    }
    cards.push(resolved);
    if (card.card_type === 'collection') collections[card.id] = resolved;
  }

  return { cards, collections, vocab };
}

export async function buildIndex(root: string): Promise<CardIndex> {
  return buildFromFiles(root, await cardFiles(root));
}

/** Resolve only named packs, without reading or writing the library-wide index. Invalid/path-like ids are ignored. */
export async function buildPackIndex(root: string, packIds: readonly string[]): Promise<CardIndex> {
  const files: string[] = [];
  for (const id of [...new Set(packIds)].filter((candidate) => PACK_ID.test(candidate)).sort()) {
    files.push(...(await cardFilesFor(root, 'packs', id)));
    files.push(...(await cardFilesFor(root, 'sets', id)));
  }
  return buildFromFiles(root, files);
}

export async function writeIndex(root: string, index: CardIndex, started?: number): Promise<string> {
  const path = join(root, INDEX_PATH);
  const directory = join(root, 'index');
  const temporary = join(directory, `.cards.index.${process.pid}.${randomUUID()}.tmp`);
  await mkdir(directory, { recursive: true });
  try {
    if (started !== undefined && (await newerEquivalent(path, temporary, index, started))) {
      await unlink(temporary);
      return path;
    }
    await unlink(temporary).catch(() => undefined);
    const offsets = await writeIndexJson(temporary, index);
    const identity = await stat(temporary);
    await rename(temporary, path);
    const published = await stat(path);
    if (published.dev === identity.dev && published.ino === identity.ino) {
      try {
        await writeIdIndex(root, index, offsets, published);
      } catch (error) {
        process.emitWarning(
          `could not write asset ID index: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
  return path;
}

async function freshIndex(root: string): Promise<CardIndex | null> {
  let index: CardIndex;
  let built: number;
  try {
    const path = join(root, INDEX_PATH);
    const before = await stat(path);
    const parsed = (await readIndexJson(path)) as Partial<CardIndex>;
    const after = await stat(path);
    // An atomic index replacement during worker parsing must not make old data appear fresh.
    if (
      before.dev !== after.dev ||
      before.ino !== after.ino ||
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs ||
      before.ctimeMs !== after.ctimeMs
    )
      return null;
    if (
      parsed.version !== CARD_INDEX_VERSION ||
      !Array.isArray(parsed.cards) ||
      typeof parsed.collections !== 'object' ||
      parsed.collections === null ||
      !Array.isArray(parsed.soundSets) ||
      !Array.isArray(parsed.errors) ||
      (parsed.inputs !== undefined && !Array.isArray(parsed.inputs))
    ) {
      return null;
    }
    index = parsed as CardIndex;
    built = after.mtimeMs;
  } catch {
    return null;
  }
  for (const top of TOPS) {
    const ids = await entries(join(root, top));
    for (let at = 0; at < ids.length; at += 32) {
      const timestamps = await Promise.all(
        ids.slice(at, at + 32).map(async (id) => {
          try {
            return (await stat(join(root, top, id, 'cards'))).mtimeMs;
          } catch {
            return 0;
          }
        }),
      );
      if (timestamps.some((mtime) => mtime > built)) return null;
    }
  }
  const files = await cardFiles(root);
  const paths = files.map((file) => relative(root, file));
  // A count alone cannot prove that an older cache describes the same files.
  if (!index.inputs) return null;
  if (
    index.inputs &&
    (paths.length !== index.inputs.length || paths.some((path, position) => path !== index.inputs![position]))
  )
    return null;
  for (let at = 0; at < files.length; at += 32) {
    const timestamps = await Promise.all(files.slice(at, at + 32).map(async (file) => (await stat(file)).mtimeMs));
    if (timestamps.some((mtime) => mtime > built)) return null;
  }
  return index;
}

/** True when the index is missing, uses an older cache format, is malformed, or any card file is newer. */
export async function isStale(root: string): Promise<boolean> {
  return (await freshIndex(root)) === null;
}

/** Read the index, rebuilding it when missing or stale; read-only workers use the fresh in-memory result. */
export async function loadIndex(root: string): Promise<CardIndex> {
  const current = await freshIndex(root);
  if (current) return current;
  const release = await lockIndex(root);
  try {
    if (release) {
      const refreshed = await freshIndex(root);
      if (refreshed) return refreshed;
    }
    const started = Date.now();
    const index = await buildIndex(root);
    try {
      await writeIndex(root, index, started);
    } catch (error) {
      process.emitWarning(
        `asset card index is stale and could not be written; using a fresh in-memory index (${error instanceof Error ? error.message : String(error)})`,
        { code: 'OGM_ASSET_INDEX_READ_ONLY' },
      );
    }
    return index;
  } finally {
    release?.();
  }
}
