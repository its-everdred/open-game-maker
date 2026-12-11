import { createHash } from 'node:crypto';
import { createReadStream, type Stats } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { cardFiles, INDEX_PATH, loadIndex, type CardIndex } from '@ogm/asset-cards';

import { cardIndexSnapshot, cardState } from './card-state.js';

// The API normally has one library. Keep only its most recently used index.
let cached: { root: string; fingerprint: string; indexStamp: string; index: CardIndex } | undefined;
const pending = new Map<string, Promise<CardIndex>>();

export function indexStamp(value: Stats | undefined): string {
  return `${value?.ino ?? 'missing'}:${value?.mtimeMs ?? 0}:${value?.ctimeMs ?? 0}:${value?.size ?? 0}`;
}

/** Check the already-validated index against both the catalog scan and current disk entry. */
export async function isSharedCardIndexCurrent(root: string, index: CardIndex, stamp: string): Promise<boolean> {
  const entry = cached;
  if (!entry || entry.root !== root || entry.index !== index || entry.indexStamp !== stamp) return false;
  const info = await stat(join(root, INDEX_PATH)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  return cached === entry && indexStamp(info) === stamp;
}

async function fingerprint(root: string): Promise<{ value: string; stamp: string }> {
  const files = [join(root, INDEX_PATH), ...(await cardFiles(root))];
  const hash = createHash('sha256');
  let stamp = '';
  for (let offset = 0; offset < files.length; offset += 32) {
    const slice = files.slice(offset, offset + 32);
    const stats = await Promise.all(
      slice.map((file) =>
        stat(file).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return undefined;
          throw error;
        }),
      ),
    );
    for (let i = 0; i < slice.length; i++) {
      const value = stats[i];
      if (offset + i === 0) stamp = indexStamp(value);
      hash.update(
        `${relative(root, slice[i]!)}\0${value?.ino ?? 'missing'}\0${value?.mtimeMs ?? 0}\0${value?.ctimeMs ?? 0}\0${value?.size ?? 0}\n`,
      );
    }
  }
  return { value: hash.digest('hex'), stamp };
}

// Compare with the bounded JSON writer's exact bytes without parsing another
// copy of a large index. A concurrent replacement is checked again afterwards.
async function matchesWrittenIndex(root: string, index: CardIndex): Promise<boolean> {
  const expected = createHash('sha256');
  const { cards, ...rest } = index;
  const head = JSON.stringify(rest);
  expected.update(`${head.slice(0, -1)},"cards":[`);
  for (let at = 0; at < cards.length; at += 128) {
    const batch = JSON.stringify(cards.slice(at, at + 128));
    expected.update(`${at ? ',' : ''}${batch.slice(1, -1)}`);
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  expected.update(']}\n');
  const actual = createHash('sha256');
  try {
    for await (const chunk of createReadStream(join(root, INDEX_PATH))) actual.update(chunk as Buffer);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
  return expected.digest('hex') === actual.digest('hex');
}

/** Share concurrent parses and reuse an index only while its on-disk inputs match. */
export function sharedCardIndex(root: string): Promise<CardIndex> {
  const existing = pending.get(root);
  if (existing) return existing;
  const request = (async () => {
    // loadIndex creates this directory when rebuilding. Include that creation
    // before taking the input snapshot, while preserving read-only fallback.
    await mkdir(join(root, 'index')).catch(() => undefined);
    const before = await fingerprint(root);
    if (cached?.root === root && cached.fingerprint === before.value) return cached.index;
    // Release the old index before rebuilding; callers already using it own their reference.
    cached = undefined;
    const inputsBefore = await cardState(root, false);
    const index = await loadIndex(root);
    const after = await cardIndexSnapshot(root);
    const inputsStable = inputsBefore === after.state;
    if (
      inputsStable &&
      (before.value === after.fingerprint ||
        ((await matchesWrittenIndex(root, index)) && after.fingerprint === (await fingerprint(root)).value))
    )
      cached = { root, fingerprint: after.fingerprint, indexStamp: indexStamp(after.indexStat), index };
    return index;
  })().finally(() => pending.delete(root));
  pending.set(root, request);
  return request;
}
