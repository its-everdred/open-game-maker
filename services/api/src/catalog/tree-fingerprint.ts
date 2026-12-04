import { createHash } from 'node:crypto';
import { lstat, opendir, realpath } from 'node:fs/promises';
import { join, relative } from 'node:path';

type Directory = { key: string; digest: string; children: string[]; fonts: string[] };

/** Cache directory listings, while checking directory and font metadata on every pass. */
export function treeFingerprinter(): (
  base: string,
  directory: string,
) => Promise<{ value: string; newestChange: number }> {
  const cached = new Map<string, Directory>();
  return async (base, directory) => {
    const root = join(base, directory);
    const hash = createHash('sha256');
    const visited = new Set<string>();
    let processed = 0;
    let newestChange = 0;
    async function walk(directoryPath: string): Promise<void> {
      const path = join(root, directoryPath);
      const info = await lstat(path);
      if (!info.isDirectory() || info.isSymbolicLink()) return;
      newestChange = Math.max(newestChange, info.ctimeMs);
      visited.add(directoryPath);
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
          if (entry.isDirectory()) children.push(join(directoryPath, entry.name));
          else if (entry.isFile() && /\.(?:ttf|otf)$/i.test(entry.name)) fonts.push(join(directoryPath, entry.name));
        }
        item = { key, digest: digest.toString('hex'), children: children.sort(), fonts: fonts.sort() };
        cached.set(directoryPath, item);
      }
      hash.update(`${relative(base, path)}\0${item.digest}\n`);
      for (const font of item.fonts) {
        const fontPath = join(root, font);
        const value = await lstat(fontPath).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return undefined;
          throw error;
        });
        newestChange = Math.max(newestChange, value?.ctimeMs ?? 0);
        hash.update(
          `${relative(base, fontPath)}\0${value?.mtimeMs ?? 'missing'}\0${value?.ctimeMs ?? 0}\0${value?.size ?? 0}\n`,
        );
      }
      for (const child of item.children) await walk(child);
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
    for (const path of cached.keys()) if (!visited.has(path)) cached.delete(path);
    return { value: `${directory}\0${hash.digest('hex')}`, newestChange };
  };
}
