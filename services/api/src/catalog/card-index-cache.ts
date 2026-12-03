import { createHash } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { cardFiles, INDEX_PATH, loadIndex, type CardIndex } from '@ogm/asset-cards';

// The API normally has one library. Keep only its most recently used index.
let cached: { root: string; fingerprint: string; index: CardIndex } | undefined;
const pending = new Map<string, Promise<CardIndex>>();

async function fingerprint(root: string): Promise<string> {
  const files = [join(root, INDEX_PATH), ...(await cardFiles(root))];
  const hash = createHash('sha256');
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
      hash.update(
        `${relative(root, slice[i]!)}\0${value?.ino ?? 'missing'}\0${value?.mtimeMs ?? 0}\0${value?.ctimeMs ?? 0}\0${value?.size ?? 0}\n`,
      );
    }
  }
  return hash.digest('hex');
}

/** Share concurrent parses and reuse an index only while its on-disk inputs match. */
export function sharedCardIndex(root: string): Promise<CardIndex> {
  const existing = pending.get(root);
  if (existing) return existing;
  const request = (async () => {
    const before = await fingerprint(root);
    if (cached?.root === root && cached.fingerprint === before) return cached.index;
    // Release the old index before rebuilding; callers already using it own their reference.
    cached = undefined;
    const index = await loadIndex(root);
    const after = await fingerprint(root);
    // loadIndex may rewrite the index. A later request rechecks it before reuse.
    if (before === after) cached = { root, fingerprint: after, index };
    return index;
  })().finally(() => pending.delete(root));
  pending.set(root, request);
  return request;
}
