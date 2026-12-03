import { createHash } from 'node:crypto';
import { realpath, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

import {
  INDEX_PATH,
  USED_IN_PATH,
  cardFiles,
  loadCatalog,
  readUsedIn,
  usedInByAsset,
  type CardIndex,
  type CatalogIndex,
} from '@ogm/asset-cards';

import { sharedCardIndex } from './card-index-cache.js';
import { cardState } from './card-state.js';
import { treeFingerprinter } from './tree-fingerprint.js';

async function fingerprint(
  root: string,
  current: CatalogIndex,
  trees: Map<string, ReturnType<typeof treeFingerprinter>>,
): Promise<{ value: string; usage: string; newestChange: number }> {
  const files = [
    join(root, 'catalog.json'),
    join(root, INDEX_PATH),
    ...(await cardFiles(root)),
    ...current.packs.map((pack) => join(root, 'packs', pack.id, 'pack.json')),
  ];
  const hash = createHash('sha256');
  let newestChange = 0;
  const usage = await usageState(root);
  newestChange = Math.max(newestChange, usage.newestChange);
  const usageKey = usage.key;
  for (let offset = 0; offset < files.length; offset += 32) {
    const slice = files.slice(offset, offset + 32);
    const info = await Promise.all(
      slice.map((file) =>
        stat(file).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return undefined;
          throw error;
        }),
      ),
    );
    for (let at = 0; at < slice.length; at++) {
      const value = info[at];
      if (slice[at] !== join(root, INDEX_PATH)) newestChange = Math.max(newestChange, value?.ctimeMs ?? Date.now());
      hash.update(
        `${relative(root, slice[at]!)}\0${value?.ino ?? 'missing'}\0${value?.mtimeMs ?? 0}\0${value?.ctimeMs ?? 0}\0${value?.size ?? 0}\n`,
      );
    }
  }
  const base = await realpath(root);
  const roots = new Set(current.uncardedRoots);
  for (const key of trees.keys()) if (!roots.has(key)) trees.delete(key);
  for (const directory of current.uncardedRoots) {
    let tree = trees.get(directory);
    if (!tree) {
      tree = treeFingerprinter();
      trees.set(directory, tree);
    }
    const result = await tree(base, directory);
    hash.update(result.value);
    newestChange = Math.max(newestChange, result.newestChange);
  }
  return { value: hash.digest('hex'), usage: usageKey, newestChange };
}

async function usageState(root: string): Promise<{ key: string; directory: string; newestChange: number }> {
  const [usage, parent] = await Promise.all(
    [join(root, USED_IN_PATH), join(root, 'index')].map((path) =>
      stat(path).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      }),
    ),
  );
  return {
    key: `${usage?.ino ?? 'missing'}:${usage?.mtimeMs ?? 0}:${usage?.ctimeMs ?? 0}:${usage?.size ?? 0}`,
    directory: `${parent?.ino ?? 'missing'}:${parent?.ctimeMs ?? 0}`,
    newestChange: usage?.ctimeMs ?? 0,
  };
}

async function refreshUsage(root: string, current: CatalogIndex): Promise<void> {
  const index = await readUsedIn(root).catch((error: unknown) => {
    console.error(
      `used-in index unreadable, serving no usage: ${error instanceof Error ? error.message : String(error)}`,
    );
    return { version: 1 as const, games: {} };
  });
  const usage = usedInByAsset(index);
  // Commit the new badges and map in one turn so readers cannot observe a
  // mixture of two usage generations.
  for (const asset of current.assets) {
    asset.usedIn = usage.get(asset.id) ?? [];
  }
  current.usedIn = usage;
}

/** Share one projection across catalogue and media requests; a failed refresh keeps the last good index. */
export function catalogCache(
  root: string | undefined,
  now: () => number = Date.now,
): () => Promise<CatalogIndex | undefined> {
  const trees = new Map<string, ReturnType<typeof treeFingerprinter>>();
  let current: CatalogIndex | undefined;
  let refreshed = 0;
  let loading: Promise<CatalogIndex> | undefined;
  let previousFingerprint: string | undefined;
  let previousUsage: string | undefined;
  return async () => {
    if (!root) return undefined;
    if (!loading && (!current || now() - refreshed > 5000)) {
      loading = (async () => {
        const started = Date.now();
        let before: string | undefined;
        let usageBefore: string | undefined;
        const cardsBefore = current ? undefined : await cardState(root, false);
        const initialUsage = current ? undefined : await usageState(root);
        if (current) {
          const state = await fingerprint(root, current, trees);
          before = state.value;
          usageBefore = state.usage;
          if (before === previousFingerprint) {
            if (usageBefore !== previousUsage) {
              await refreshUsage(root, current);
              const after = await fingerprint(root, current, trees);
              previousUsage = usageBefore === after.usage ? after.usage : undefined;
            }
            return current;
          }
        }
        let loadedIndex: CardIndex | undefined;
        const result = await loadCatalog(root, undefined, async (library) => {
          loadedIndex = await sharedCardIndex(library);
          return loadedIndex;
        });
        const after = await fingerprint(root, result, trees);
        const cardsStable = cardsBefore === undefined || cardsBefore === (await cardState(root, false));
        const indexStable =
          before !== undefined || (loadedIndex !== undefined && loadedIndex === (await sharedCardIndex(root)));
        const usageAfter = initialUsage ? await usageState(root) : undefined;
        const usageStable =
          !initialUsage ||
          (initialUsage.key === usageAfter?.key &&
            (!initialUsage.key.startsWith('missing:') || initialUsage.directory === usageAfter.directory));
        // An initial load has no prior fingerprint. Only adopt its result when no
        // observed input changed during (or immediately before) the load.
        previousFingerprint =
          before === after.value ||
          (before === undefined && cardsStable && usageStable && indexStable && after.newestChange < started - 1000)
            ? after.value
            : undefined;
        previousUsage = before === undefined || usageBefore === after.usage ? after.usage : undefined;
        return result;
      })()
        .then((result) => {
          current = result;
          refreshed = now();
          return result;
        })
        .catch((error: unknown) => {
          // A refresh can read catalog.json mid-write: keep serving the last good index and retry after the window.
          if (current) refreshed = now();
          throw error;
        })
        .finally(() => {
          loading = undefined;
        });
    }
    if (!current) return loading?.catch(() => undefined);
    if (loading) void loading.catch(() => undefined);
    return current;
  };
}
