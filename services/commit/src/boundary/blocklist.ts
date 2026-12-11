import { constants } from 'node:fs';
import { lstat, open, readFile, readdir, stat } from 'node:fs/promises';

export type BlocklistLoader = {
  load(): Promise<ReadonlySet<string> | null>;
  registered?(): Promise<ReadonlySet<string> | null>;
};

export function parseBlocklist(content: string): Set<string> {
  const hashes = new Set<string>();
  for (const line of content.split(/\r?\n/u)) {
    const hash = /^([0-9a-f]{64})(?:\s|$)/iu.exec(line.trim())?.[1];
    if (hash !== undefined) hashes.add(hash.toLocaleLowerCase());
  }
  return hashes;
}

export function createBlocklistLoader(
  path: string,
  warn: (message: string) => void = () => {},
  options: { requireRegistry?: boolean } = {},
): BlocklistLoader {
  let baseFingerprint: string | undefined;
  let base = new Set<string>();
  const privateHashes = new Set<string>();
  let combined = new Set<string>();
  let journalIdentity: string | undefined;
  let journalSize = 0;
  let journalMtime = 0n;
  let journalTainted = false;
  let queue: Promise<void> = Promise.resolve();
  let warned = false;

  async function readJournal(
    file: string,
    start: number,
    end: number,
  ): Promise<{ hashes: Set<string>; tainted: boolean }> {
    const result = new Set<string>();
    if (start === end) return { hashes: result, tainted: false };
    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
    let carry = '';
    try {
      const buffer = Buffer.alloc(64 * 1024);
      let position = start;
      while (position < end) {
        const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, end - position), position);
        if (!bytesRead) throw new Error('private thumbnail journal truncated');
        position += bytesRead;
        const lines = `${carry}${buffer.toString('ascii', 0, bytesRead)}`.split('\n');
        carry = lines.pop()!;
        for (const hash of lines) {
          if (!/^[a-f0-9]{64}$/.test(hash)) journalTainted = true;
          else result.add(hash);
        }
      }
      if (carry) journalTainted = true;
      return { hashes: result, tainted: journalTainted };
    } finally {
      await handle.close();
    }
  }

  async function loadNow(): Promise<ReadonlySet<string> | null> {
    try {
      const metadata = await stat(path, { bigint: true });
      const nextBase = `${metadata.ino}:${metadata.mtimeNs}:${metadata.ctimeNs}:${metadata.size}`;
      if (nextBase !== baseFingerprint) {
        base = parseBlocklist(await readFile(path, 'utf8'));
        baseFingerprint = nextBase;
        combined = new Set([...base, ...privateHashes]);
      }
      const markerDir = `${path}.catalogue.d`;
      const required = await lstat(`${path}.catalogue.required`).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      });
      if (required && (!required.isFile() || required.isSymbolicLink())) return null;
      if (options.requireRegistry && !required) return null;
      const markers = await lstat(markerDir, { bigint: true }).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      });
      const journalPath = `${path}.catalogue.log`;
      const journal = await lstat(journalPath, { bigint: true }).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      });
      if (
        !!required !== !!markers ||
        !!required !== !!journal ||
        (markers && (!markers.isDirectory() || markers.isSymbolicLink()))
      )
        return null;
      if (required && markers && journal) {
        if (!journal.isFile() || journal.isSymbolicLink() || journal.size > BigInt(Number.MAX_SAFE_INTEGER))
          return null;
        const identity = `${journal.dev}:${journal.ino}`;
        const size = Number(journal.size);
        if (
          journalIdentity &&
          (journalIdentity !== identity ||
            size < journalSize ||
            (size === journalSize && journal.mtimeNs !== journalMtime))
        ) {
          journalTainted = true;
          journalSize = 0;
        }
        const first = !journalIdentity;
        if (first || journalTainted) {
          for (const entry of await readdir(markerDir, { withFileTypes: true }))
            if (entry.isFile() && /^[a-f0-9]{64}$/.test(entry.name)) privateHashes.add(entry.name);
        }
        const additions = await readJournal(journalPath, journalSize, size);
        if (additions.tainted) {
          for (const entry of await readdir(markerDir, { withFileTypes: true }))
            if (entry.isFile() && /^[a-f0-9]{64}$/.test(entry.name)) privateHashes.add(entry.name);
        }
        for (const hash of additions.hashes) {
          privateHashes.add(hash);
          combined.add(hash);
        }
        journalIdentity = identity;
        journalSize = size;
        journalMtime = journal.mtimeNs;
        if (first || journalTainted) combined = new Set([...base, ...privateHashes]);
      }
      warned = false;
      return combined;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      baseFingerprint = undefined;
      if (!warned) {
        warn('boundary blocklist unavailable');
        warned = true;
      }
      return null;
    }
  }

  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = queue.then(work);
    queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
  return {
    load: () => enqueue(loadNow),
    registered: () => enqueue(async () => (options.requireRegistry && (await loadNow()) ? privateHashes : null)),
  };
}
