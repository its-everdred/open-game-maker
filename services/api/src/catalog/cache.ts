import { createHash } from 'node:crypto';
import { mkdir, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';

import {
  INDEX_PATH,
  NO_USAGE,
  USED_IN_PATH,
  cardFileGroups,
  loadCatalog,
  readUsedIn,
  usedInByAsset,
  type CardIndex,
  type CatalogIndex,
} from '@ogm/asset-cards';

import { isSharedCardIndexCurrent, sharedCardIndex } from './card-index-cache.js';
import { scanCardMetadata } from './card-scan.js';
import { cardState } from './card-state.js';
import { treeFingerprinter } from './tree-fingerprint.js';

async function fingerprint(
  root: string,
  current: CatalogIndex,
  trees: Map<string, ReturnType<typeof treeFingerprinter>>,
): Promise<{ value: string; content: string; indexStamp: string; usage: string; newestChange: number }> {
  const content = createHash('sha256');
  const indexPath = join(root, INDEX_PATH);
  const usage = await usageState(root);
  const usageKey = usage.key;
  const files = [join(root, 'catalog.json'), indexPath];
  for await (const group of cardFileGroups(root)) for (const file of group) files.push(file);
  for (const pack of current.packs) files.push(join(root, 'packs', pack.id, 'pack.json'));
  const scan = await scanCardMetadata({
    root,
    indexPath,
    files,
    includeIndex: false,
    state: false,
    fingerprint: false,
    catalog: true,
  });
  // The file digest is internal to this cache; tree digests are folded into the same stable content key.
  content.update(scan.catalog!);
  const stamp = scan.stamp;
  let newestChange = Math.max(usage.newestChange, scan.newestChange!);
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
    content.update(result.value);
    newestChange = Math.max(newestChange, result.newestChange);
  }
  const contentValue = content.digest('hex');
  return {
    value: `${stamp}\0${contentValue}`,
    content: contentValue,
    indexStamp: stamp,
    usage: usageKey,
    newestChange,
  };
}

async function usageState(root: string): Promise<{ key: string; newestChange: number }> {
  const usage = await stat(join(root, USED_IN_PATH)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  return {
    key: `${usage?.ino ?? 'missing'}:${usage?.mtimeMs ?? 0}:${usage?.ctimeMs ?? 0}:${usage?.size ?? 0}`,
    newestChange: usage?.ctimeMs ?? 0,
  };
}

async function readUsage(root: string): ReturnType<typeof readUsedIn> {
  return readUsedIn(root).catch((error: unknown) => {
    console.error(
      `used-in index unreadable, serving no usage: ${error instanceof Error ? error.message : String(error)}`,
    );
    return { version: 1 as const, games: {} };
  });
}

async function refreshUsage(root: string, current: CatalogIndex): Promise<void> {
  const index = await readUsage(root);
  const usage = usedInByAsset(index);
  // Commit the new badges and map in one turn so readers cannot observe a
  // mixture of two usage generations.
  for (const asset of current.assets) {
    asset.usedIn = usage.get(asset.id) ?? NO_USAGE;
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
  let unstableFingerprint: string | undefined;
  let previousUsage: string | undefined;
  return async () => {
    if (!root) return undefined;
    if (!loading && (!current || now() - refreshed > 5000)) {
      loading = (async () => {
        const started = Date.now();
        let before: string | undefined;
        let contentBefore: string | undefined;
        let usageBefore: string | undefined;
        // loadIndex may create this directory. Do so before the snapshot so its
        // own write does not look like a concurrent library change.
        if (!current) await mkdir(join(root, 'index')).catch(() => undefined);
        const cardsBefore = current ? undefined : await cardState(root, false);
        const initialUsage = current ? undefined : await usageState(root);
        const usageSnapshot = initialUsage
          ? initialUsage.key.startsWith('missing:')
            ? { version: 1 as const, games: {} }
            : await readUsage(root)
          : undefined;
        if (current) {
          const state = await fingerprint(root, current, trees);
          before = state.value;
          contentBefore = state.content;
          usageBefore = state.usage;
          if (before === previousFingerprint) {
            if (usageBefore !== previousUsage) {
              await refreshUsage(root, current);
              const after = await fingerprint(root, current, trees);
              previousUsage = usageBefore === after.usage ? after.usage : undefined;
            }
            return current;
          }
          // After a load raced an intake, wait for two matching observations
          // before building again. The current projection remains available.
          if (unstableFingerprint !== undefined && before !== unstableFingerprint) {
            unstableFingerprint = before;
            if (usageBefore !== previousUsage) {
              await refreshUsage(root, current);
              const usageAfter = await usageState(root);
              previousUsage = usageBefore === usageAfter.key ? usageAfter.key : undefined;
            }
            return current;
          }
        }
        let loadedIndex: CardIndex | undefined;
        const result = await loadCatalog(
          root,
          undefined,
          async (library) => {
            loadedIndex = await sharedCardIndex(library);
            return loadedIndex;
          },
          usageSnapshot ? async () => usageSnapshot : readUsedIn,
        );
        const after = await fingerprint(root, result, trees);
        const cardsStable = cardsBefore === undefined || cardsBefore === (await cardState(root, false));
        // A card refresh can rewrite its own index. Reuse the projection only if
        // all other inputs stayed fixed and the loaded index is still current.
        let indexStable = before === after.value;
        if (!indexStable && loadedIndex !== undefined) {
          // Never rebuild here: a card writer would hold the first catalogue back
          // for a whole rebuild. If unproven, the next refresh rebuilds in the background.
          if (before === undefined)
            indexStable = await isSharedCardIndexCurrent(root, loadedIndex, after.indexStamp).catch(() => false);
          else if (contentBefore === after.content) {
            // An unreadable or replaced index invalidates this check, not the
            // completed projection; the next refresh will retry it.
            indexStable = await isSharedCardIndexCurrent(root, loadedIndex, after.indexStamp).catch(() => false);
          }
        }
        const usageAfter = initialUsage ? await usageState(root) : undefined;
        const usageStable = !initialUsage || initialUsage.key === usageAfter?.key;
        // An initial load has no prior fingerprint. Only adopt its result when no
        // observed input changed during (or immediately before) the load.
        previousFingerprint =
          before === after.value ||
          (before !== undefined && contentBefore === after.content && indexStable) ||
          (before === undefined && cardsStable && usageStable && indexStable && after.newestChange < started - 1000)
            ? after.value
            : undefined;
        unstableFingerprint = previousFingerprint === undefined ? after.value : undefined;
        previousUsage =
          before === undefined
            ? usageStable && initialUsage?.key === after.usage
              ? after.usage
              : undefined
            : usageBefore === after.usage
              ? after.usage
              : undefined;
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
