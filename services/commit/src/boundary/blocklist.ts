import { lstat, readFile, readdir, stat } from 'node:fs/promises';

export type BlocklistLoader = { load(): Promise<ReadonlySet<string> | null> };

export function parseBlocklist(content: string): Set<string> {
  const hashes = new Set<string>();
  for (const line of content.split(/\r?\n/u)) {
    const hash = /^([0-9a-f]{64})(?:\s|$)/iu.exec(line.trim())?.[1];
    if (hash !== undefined) hashes.add(hash.toLocaleLowerCase());
  }
  return hashes;
}

export function createBlocklistLoader(path: string, warn: (message: string) => void = () => {}): BlocklistLoader {
  let fingerprint: string | undefined;
  let cached: ReadonlySet<string> | null = null;
  let warned = false;

  return {
    async load(): Promise<ReadonlySet<string> | null> {
      try {
        const metadata = await stat(path, { bigint: true });
        const markerDir = `${path}.catalogue.d`;
        const required = await lstat(`${path}.catalogue.required`).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return undefined;
          throw error;
        });
        if (required && (!required.isFile() || required.isSymbolicLink())) return null;
        const markers = await lstat(markerDir, { bigint: true }).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return undefined;
          throw error;
        });
        if ((required && !markers) || (markers && (!markers.isDirectory() || markers.isSymbolicLink()))) return null;
        const nextFingerprint = `${metadata.ino}:${metadata.mtimeNs}:${metadata.ctimeNs}:${metadata.size}:${markers?.ino ?? ''}:${markers?.mtimeNs ?? ''}:${markers?.ctimeNs ?? ''}:${!!required}`;
        if (nextFingerprint === fingerprint) return cached;
        const hashes = parseBlocklist(await readFile(path, 'utf8'));
        if (markers) {
          for (const entry of await readdir(markerDir, { withFileTypes: true }))
            if (entry.isFile() && /^[a-f0-9]{64}$/.test(entry.name)) hashes.add(entry.name);
        }
        cached = hashes;
        fingerprint = nextFingerprint;
        warned = false;
        return cached;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        fingerprint = undefined;
        cached = null;
        if (!warned) {
          warn('boundary blocklist unavailable');
          warned = true;
        }
        return null;
      }
    },
  };
}
