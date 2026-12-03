import { createHash } from 'node:crypto';
import { lstat, readdir, realpath, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { USED_IN_PATH, cardFiles, loadCatalog, readUsedIn, usedInByAsset, type CatalogIndex } from '@ogm/asset-cards';

import { sharedCardIndex } from './card-index-cache.js';
import { treeFingerprinter } from './tree-fingerprint.js';

async function cardState(root: string): Promise<string> {
  const files = await cardFiles(root);
  const hash = createHash('sha256');
  // Directory metadata catches files created and removed during a load, even
  // when the set of card paths is identical at both ends of the load.
  async function directory(path: string, recurse: boolean): Promise<void> {
    const info = await lstat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined;
      throw error;
    });
    hash.update(`${relative(root, path)}\0${info?.ino ?? 'missing'}\0${info?.ctimeMs ?? 0}\n`);
    if (!recurse || !info?.isDirectory() || info.isSymbolicLink()) return;
    const entries = await readdir(path, { withFileTypes: true });
    for (const entry of entries.filter((entry) => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
      await directory(join(path, entry.name), true);
    }
  }
  await directory(root, false);
  for (const top of ['packs', 'inspiration', 'sets']) {
    const path = join(root, top);
    await directory(path, false);
    const ids = await readdir(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return [];
      throw error;
    });
    for (const id of ids.sort()) {
      await directory(join(path, id), false);
      await directory(join(path, id, 'cards'), true);
    }
  }
  for (let offset = 0; offset < files.length; offset += 32) {
    const slice = files.slice(offset, offset + 32);
    const values = await Promise.all(
      slice.map((file) =>
        stat(file).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return undefined;
          throw error;
        }),
      ),
    );
    for (let at = 0; at < slice.length; at++) {
      const value = values[at];
      hash.update(
        `${relative(root, slice[at]!)}\0${value?.ino ?? 'missing'}\0${value?.ctimeMs ?? 0}\0${value?.size ?? 0}\n`,
      );
    }
  }
  return hash.digest('hex');
}

async function fingerprint(
  root: string,
  current: CatalogIndex,
  trees: Map<string, ReturnType<typeof treeFingerprinter>>,
): Promise<{ value: string; usage: string; newestChange: number }> {
  const files = [
    join(root, 'catalog.json'),
    ...(await cardFiles(root)),
    ...current.packs.map((pack) => join(root, 'packs', pack.id, 'pack.json')),
  ];
  const hash = createHash('sha256');
  let newestChange = 0;
  const usage = await stat(join(root, USED_IN_PATH)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  newestChange = Math.max(newestChange, usage?.ctimeMs ?? Date.now());
  const usageKey = `${usage?.ino ?? 'missing'}:${usage?.mtimeMs ?? 0}:${usage?.ctimeMs ?? 0}:${usage?.size ?? 0}`;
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
      newestChange = Math.max(newestChange, value?.ctimeMs ?? Date.now());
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

async function refreshUsage(root: string, current: CatalogIndex): Promise<void> {
  const index = await readUsedIn(root).catch((error: unknown) => {
    console.error(
      `used-in index unreadable, serving no usage: ${error instanceof Error ? error.message : String(error)}`,
    );
    return { version: 1 as const, games: {} };
  });
  const usage = usedInByAsset(index);
  for (let at = 0; at < current.assets.length; at++) {
    if (at % 128 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
    const asset = current.assets[at]!;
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
        const cardsBefore = current ? undefined : await cardState(root);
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
        const result = await loadCatalog(root, undefined, sharedCardIndex);
        const after = await fingerprint(root, result, trees);
        const cardsStable = cardsBefore === undefined || cardsBefore === (await cardState(root));
        // An initial load has no prior fingerprint. Only adopt its result when no
        // observed input changed during (or immediately before) the load.
        previousFingerprint =
          before === after.value || (before === undefined && cardsStable && after.newestChange < started - 1000)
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
