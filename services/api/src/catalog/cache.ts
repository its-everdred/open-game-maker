import { createHash } from 'node:crypto';
import { lstat, readdir, realpath, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { USED_IN_PATH, cardFiles, cooperativeSort, loadCatalog, type CatalogIndex } from '@ogm/asset-cards';

async function fingerprint(root: string, current: CatalogIndex): Promise<string> {
  const renderRoot = join(root, 'review', 'pack-renders');
  const folders = await readdir(renderRoot, { withFileTypes: true }).catch(() => []);
  const renderFiles = (
    await Promise.all(
      folders
        .filter((entry) => entry.isDirectory() && /^[a-z0-9-]+$/.test(entry.name))
        .map(async (entry) => {
          const dir = join(renderRoot, entry.name);
          const names = await readdir(dir).catch(() => []);
          return [
            dir,
            ...names
              .filter((name) => name === 'visual-option.json' || /^[a-z0-9._-]+\.mp4$/.test(name))
              .map((name) => join(dir, name)),
          ];
        }),
    )
  )
    .flat()
    .sort();
  const files = [
    ...['realistic-3d-fantasy', 'stylized-nature'].map((set) => join(root, 'sets', set, 'set.card.json')),
    ...renderFiles,
    join(root, 'catalog.json'),
    join(root, USED_IN_PATH),
    ...(await cardFiles(root)),
    ...current.packs.map((pack) => join(root, 'packs', pack.id, 'pack.json')),
  ];
  const hash = createHash('sha256');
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
      hash.update(`${relative(root, slice[at]!)}\0${value?.mtimeMs ?? 'missing'}\0${value?.size ?? 0}\n`);
    }
  }
  const base = await realpath(root);
  for (const directory of current.uncardedRoots) {
    const path = join(base, directory);
    const entries = await (async () => {
      const [info, resolved] = await Promise.all([lstat(path), realpath(path)]);
      if (!info.isDirectory() || info.isSymbolicLink() || resolved !== path) return [];
      return readdir(path, { recursive: true, withFileTypes: true });
    })().catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const unsorted: string[] = [];
    for (let at = 0; at < entries.length; at++) {
      if (at % 128 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
      const entry = entries[at]!;
      unsorted.push(
        `${relative(base, join(entry.parentPath, entry.name))}\0${entry.isFile() ? 'f' : entry.isDirectory() ? 'd' : 'other'}`,
      );
    }
    const names = await cooperativeSort(unsorted, (a, b) => (a < b ? -1 : a > b ? 1 : 0));
    hash.update(`${directory}\0`);
    for (let at = 0; at < names.length; at++) {
      if (at % 128 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
      hash.update(`${names[at]}\n`);
    }
    if (!names.length) hash.update('\n');
    // Font metadata is measured from the file itself, so replacing a file in place must invalidate it too.
    const fontPaths: string[] = [];
    for (let at = 0; at < entries.length; at++) {
      if (at % 128 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
      const entry = entries[at]!;
      if (entry.isFile() && /\.(?:ttf|otf)$/i.test(entry.name)) fontPaths.push(join(entry.parentPath, entry.name));
    }
    const fonts = await cooperativeSort(fontPaths, (a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (let offset = 0; offset < fonts.length; offset += 32) {
      const slice = fonts.slice(offset, offset + 32);
      const info = await Promise.all(
        slice.map((file) =>
          lstat(file).catch((error: NodeJS.ErrnoException) => {
            if (error.code === 'ENOENT') return undefined;
            throw error;
          }),
        ),
      );
      for (let at = 0; at < slice.length; at++) {
        const value = info[at];
        hash.update(
          `${relative(base, slice[at]!)}\0${value?.mtimeMs ?? 'missing'}\0${value?.ctimeMs ?? 0}\0${value?.size ?? 0}\n`,
        );
      }
    }
  }
  return hash.digest('hex');
}

/** Share one projection across catalogue and media requests; a failed refresh keeps the last good index. */
export function catalogCache(
  root: string | undefined,
  now: () => number = Date.now,
): () => Promise<CatalogIndex | undefined> {
  let current: CatalogIndex | undefined;
  let refreshed = 0;
  let loading: Promise<CatalogIndex> | undefined;
  let previousFingerprint: string | undefined;
  return async () => {
    if (!root) return undefined;
    if (!loading && (!current || now() - refreshed > 5000)) {
      loading = (async () => {
        let before: string | undefined;
        if (current) {
          before = await fingerprint(root, current);
          if (before === previousFingerprint) return current;
        }
        const result = await loadCatalog(root);
        const after = await fingerprint(root, result);
        previousFingerprint = before === after ? after : undefined;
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
