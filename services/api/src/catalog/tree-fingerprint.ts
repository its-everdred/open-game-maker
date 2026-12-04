import { createHash } from 'node:crypto';
import { lstat, opendir, realpath } from 'node:fs/promises';
import { join, relative } from 'node:path';

type Directory = { key: string; digest: string; children: string[]; fonts: string[]; seen: number };

/** Cache a bounded number of directory listings, while checking metadata on every pass. */
export function treeFingerprinter(
  cacheLimit = 256,
): (base: string, directory: string) => Promise<{ value: string; newestChange: number }> {
  const cached = new Map<string, Directory>();
  let generation = 0;
  return async (base, directory) => {
    const root = join(base, directory);
    const hash = createHash('sha256');
    const currentGeneration = ++generation;
    let processed = 0;
    let newestChange = 0;
    async function walk(directoryPath: string): Promise<void> {
      const path = join(root, directoryPath);
      const info = await lstat(path);
      if (!info.isDirectory() || info.isSymbolicLink()) return;
      newestChange = Math.max(newestChange, info.ctimeMs);
      const key = `${info.ino}:${info.mtimeMs}:${info.ctimeMs}`;
      let item = cached.get(directoryPath);
      if (!item || item.key !== key) {
        const entries = await opendir(path);
        const digest = Buffer.alloc(32);
        const children: string[] = [];
        const fonts: string[] = [];
        for await (const entry of entries) {
          if (++processed % 128 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
          const name = relative(base, join(path, entry.name));
          const value = `${name}\0${entry.isFile() ? 'f' : entry.isDirectory() ? 'd' : 'other'}`;
          const entryHash = createHash('sha256').update(value).digest();
          for (let i = 0; i < digest.length; i++) digest[i] = digest[i]! ^ entryHash[i]!;
          if (entry.isDirectory()) children.push(entry.name);
          else if (entry.isFile() && /\.(?:ttf|otf)$/i.test(entry.name)) fonts.push(entry.name);
        }
        item = {
          key,
          digest: digest.toString('hex'),
          children: children.sort(),
          fonts: fonts.sort(),
          seen: currentGeneration,
        };
        // Keep the first listings hot. Evicting them on every scan would make
        // a tree larger than the limit miss the cache on every directory.
        if (cached.has(directoryPath) || cached.size < cacheLimit) cached.set(directoryPath, item);
      }
      item.seen = currentGeneration;
      hash.update(`${relative(base, path)}\0${item.digest}\n`);
      for (const font of item.fonts) {
        const fontPath = join(path, font);
        const value = await lstat(fontPath).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return undefined;
          throw error;
        });
        newestChange = Math.max(newestChange, value?.ctimeMs ?? 0);
        hash.update(
          `${relative(base, fontPath)}\0${value?.mtimeMs ?? 'missing'}\0${value?.ctimeMs ?? 0}\0${value?.size ?? 0}\n`,
        );
      }
      for (const child of item.children) await walk(join(directoryPath, child));
    }
    try {
      const resolved = await realpath(root);
      if (resolved === root) await walk('');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      cached.clear();
      // Force a retry when a tree changes while being scanned.
      return { value: `${directory}\0missing`, newestChange: Date.now() };
    }
    for (const [path, item] of cached) if (item.seen !== currentGeneration) cached.delete(path);
    return { value: `${directory}\0${hash.digest('hex')}`, newestChange };
  };
}
