/** Private, device-local storage for files supplied by a player. Nothing here contacts a server. */
export type OwnedDataFile = { path: string; blob: Blob };
export type OwnedDataImport = {
  packId: string;
  files: readonly OwnedDataFile[];
  requiredPaths: readonly string[];
  edition?: string;
  /** A statement by the player, not proof of ownership or a licence. */
  provenance: 'player-confirmed';
};
export type OwnedDataPackInfo = {
  packId: string;
  edition?: string;
  provenance: 'player-confirmed';
  importedAt: string;
  persistent: boolean;
  files: { path: string; size: number }[];
};
export type OwnedDataPack = { info: OwnedDataPackInfo; files: OwnedDataFile[] };

export interface OwnedDataStoreDependencies {
  /** The currently authenticated app account; never use an ID supplied by a game. */
  currentUserId(): string | null | undefined;
  /** The current authentication session, kept in memory only to invalidate pending work on sign-out. */
  currentSessionId(): string | null | undefined;
  getRoot?: () => Promise<FileSystemDirectoryHandle>;
  requestPersistence?: () => Promise<boolean>;
  lock?: <T>(name: string, operation: () => Promise<T>) => Promise<T>;
  randomId?: () => string;
  now?: () => Date;
}

const BASE = 'ogm-owned-data-v1';
const POINTER = 'manifest.json';
const PACK_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/u;
const REVISION = /^[a-zA-Z0-9_-]{1,100}$/u;
const MAX_FILES = 10_000;
const MAX_FILE_BYTES = 4 * 1024 ** 3;
const MAX_PACK_BYTES = 8 * 1024 ** 3;

type RecordFile = { path: string; size: number; entry: string };
type PackRecord = OwnedDataPackInfo & { version: 1; revision: string; files: RecordFile[] };

function hasControlCharacters(value: string): boolean {
  for (const char of value) {
    const code = char.charCodeAt(0);
    // A lone surrogate is not a valid filename and can alias when encoded as UTF-8.
    if (code < 32 || code === 127 || (char.length === 1 && code >= 0xd800 && code <= 0xdfff)) return true;
  }
  return false;
}

function canonicalPath(path: string): string {
  return path.normalize('NFC').toLowerCase().normalize('NFC');
}

// WORKERFS and other JavaScript filesystem adapters use ordinary object maps.
const reservedSegments = new Set([...Object.getOwnPropertyNames(Object.prototype), 'prototype'].map(canonicalPath));

function safePath(path: unknown): path is string {
  return (
    typeof path === 'string' &&
    path.length > 0 &&
    path.length <= 256 &&
    !path.includes('\\') &&
    !hasControlCharacters(path) &&
    path.split('/').every((part) => {
      if (part.length === 0 || part.length > 255 || part === '.' || part === '..') return false;
      return !reservedSegments.has(canonicalPath(part));
    })
  );
}

function validEdition(edition: unknown): edition is string | undefined {
  return (
    edition === undefined ||
    (typeof edition === 'string' && edition.length > 0 && edition.length <= 128 && !hasControlCharacters(edition))
  );
}

function validatePackId(id: string): void {
  if (!PACK_ID.test(id)) throw new Error('Invalid data pack ID');
}

function validatePaths(paths: readonly string[]): void {
  const seen = new Set<string>();
  for (const path of paths) {
    if (!safePath(path)) throw new Error('Invalid data file path');
    const canonical = canonicalPath(path);
    if (seen.has(canonical)) throw new Error('Duplicate data file path');
    seen.add(canonical);
  }
  // Check both orders: a file cannot also be a directory on the target filesystem.
  for (const path of seen) {
    const parts = path.split('/');
    for (let index = 1; index < parts.length; index += 1) {
      if (seen.has(parts.slice(0, index).join('/'))) throw new Error('Conflicting data file paths');
    }
  }
}

function validateFiles(files: readonly OwnedDataFile[]): void {
  if (!Array.isArray(files) || files.length === 0 || files.length > MAX_FILES)
    throw new Error('Invalid data file count');
  validatePaths(files.map((file) => file?.path));
  let total = 0;
  for (const file of files) {
    if (!(file.blob instanceof Blob) || !Number.isSafeInteger(file.blob.size) || file.blob.size > MAX_FILE_BYTES)
      throw new Error('Invalid or oversized data file');
    total += file.blob.size;
    if (total > MAX_PACK_BYTES) throw new Error('Data pack exceeds the size limit');
  }
}

function validateImport(input: OwnedDataImport): void {
  validatePackId(input.packId);
  if (input.provenance !== 'player-confirmed' || !validEdition(input.edition)) throw new Error('Invalid provenance');
  validateFiles(input.files);
  if (!Array.isArray(input.requiredPaths) || input.requiredPaths.length === 0 || input.requiredPaths.length > MAX_FILES)
    throw new Error('Invalid required data files');
  const names = new Set(input.files.map((file) => file.path));
  for (const path of input.requiredPaths) {
    if (!safePath(path) || !names.has(path)) throw new Error(`Missing required data file: ${String(path)}`);
  }
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && error.name === 'NotFoundError';
}

async function directory(
  parent: FileSystemDirectoryHandle,
  name: string,
): Promise<FileSystemDirectoryHandle | undefined> {
  try {
    return await parent.getDirectoryHandle(name);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

async function fileHandle(parent: FileSystemDirectoryHandle, name: string): Promise<FileSystemFileHandle | undefined> {
  try {
    return await parent.getFileHandle(name);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

async function write(
  parent: FileSystemDirectoryHandle,
  name: string,
  data: Blob | string,
  beforeCommit?: () => void,
): Promise<void> {
  const file = await parent.getFileHandle(name, { create: true });
  const stream = await file.createWritable();
  try {
    await stream.write(data);
    beforeCommit?.();
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => undefined);
    throw error;
  }
}

function parseRecord(value: unknown, packId: string): PackRecord {
  if (typeof value !== 'object' || value === null) throw new Error('Stored data pack is damaged');
  const r = value as Record<string, unknown>;
  if (
    r.version !== 1 ||
    r.packId !== packId ||
    typeof r.revision !== 'string' ||
    !REVISION.test(r.revision) ||
    !validEdition(r.edition) ||
    r.provenance !== 'player-confirmed' ||
    typeof r.importedAt !== 'string' ||
    Number.isNaN(Date.parse(r.importedAt)) ||
    typeof r.persistent !== 'boolean' ||
    !Array.isArray(r.files) ||
    r.files.length === 0 ||
    r.files.length > MAX_FILES
  )
    throw new Error('Stored data pack is damaged');
  let total = 0;
  const files: RecordFile[] = r.files.map((value: unknown, index: number) => {
    if (typeof value !== 'object' || value === null) throw new Error('Stored data pack is damaged');
    const file = value as Record<string, unknown>;
    if (
      !safePath(file.path) ||
      typeof file.size !== 'number' ||
      !Number.isSafeInteger(file.size) ||
      file.size < 0 ||
      file.size > MAX_FILE_BYTES ||
      file.entry !== String(index)
    )
      throw new Error('Stored data pack is damaged');
    total += file.size;
    if (total > MAX_PACK_BYTES) throw new Error('Stored data pack is damaged');
    return { path: file.path, size: file.size, entry: file.entry };
  });
  validatePaths(files.map((file) => file.path));
  return {
    version: 1,
    packId,
    revision: r.revision,
    ...(r.edition === undefined ? {} : { edition: r.edition }),
    provenance: 'player-confirmed',
    importedAt: r.importedAt,
    persistent: r.persistent,
    files,
  };
}

async function readRecord(pack: FileSystemDirectoryHandle, packId: string): Promise<PackRecord | undefined> {
  const pointer = await fileHandle(pack, POINTER);
  if (!pointer) return undefined;
  try {
    const file = await pointer.getFile();
    // The record contains file names and sizes, never file contents.
    if (file.size > 8 * 1024 * 1024) throw new Error('record too large');
    return parseRecord(JSON.parse(await file.text()) as unknown, packId);
  } catch {
    throw new Error('Stored data pack is damaged');
  }
}

function info(record: PackRecord): OwnedDataPackInfo {
  return {
    packId: record.packId,
    ...(record.edition === undefined ? {} : { edition: record.edition }),
    provenance: record.provenance,
    importedAt: record.importedAt,
    persistent: record.persistent,
    files: record.files.map(({ path, size }) => ({ path, size })),
  };
}

/**
 * A single app origin owns this store. The account key prevents the app from mixing accounts; it is not
 * cryptographic isolation against same-origin scripts or another person with access to the browser profile.
 */
export function createOwnedDataStore(deps: OwnedDataStoreDependencies) {
  const getRoot =
    deps.getRoot ??
    (() => {
      if (!navigator.storage?.getDirectory) throw new Error('Device storage is unavailable');
      return navigator.storage.getDirectory();
    });
  const requestPersistence = deps.requestPersistence ?? (() => navigator.storage.persist());
  const lock =
    deps.lock ??
    (async <T>(name: string, operation: () => Promise<T>): Promise<T> => {
      if (!navigator.locks?.request) throw new Error('Device storage locking is unavailable');
      return navigator.locks.request(name, operation);
    });
  const randomId = deps.randomId ?? (() => crypto.randomUUID());

  async function withAccount<T>(operation: (account: string, check: () => void) => Promise<T>): Promise<T> {
    const user = deps.currentUserId();
    const session = deps.currentSessionId();
    if (!user || !session) throw new Error('Sign in to use owned game data');
    const check = () => {
      if (deps.currentUserId() !== user || deps.currentSessionId() !== session)
        throw new Error('The signed-in session changed');
    };
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(user));
    const account = `u-${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
    check();
    return lock(`${BASE}:${account}`, async () => {
      check();
      const value = await operation(account, check);
      check();
      return value;
    });
  }

  async function findAccount(account: string): Promise<FileSystemDirectoryHandle | undefined> {
    const base = await directory(await getRoot(), BASE);
    return base && directory(base, account);
  }

  return {
    async importPack(input: OwnedDataImport): Promise<OwnedDataPackInfo> {
      // Copy mutable caller input before yielding to the filesystem or lock.
      if (!Array.isArray(input.files) || !Array.isArray(input.requiredPaths)) throw new Error('Invalid data files');
      input = {
        packId: input.packId,
        edition: input.edition,
        provenance: input.provenance,
        requiredPaths: [...input.requiredPaths],
        files: input.files.map((file) => ({ path: file.path, blob: file.blob })),
      };
      validateImport(input);
      return withAccount(async (account, check) => {
        const base = await (await getRoot()).getDirectoryHandle(BASE, { create: true });
        const user = await base.getDirectoryHandle(account, { create: true });
        const pack = await user.getDirectoryHandle(`p-${input.packId}`, { create: true });
        const previousPointer = await fileHandle(pack, POINTER);
        const revision = randomId();
        if (!REVISION.test(revision) || (await directory(pack, `r-${revision}`)))
          throw new Error('Invalid data revision');
        const staging = await pack.getDirectoryHandle(`r-${revision}`, { create: true });
        let committed = false;
        let pointerAttempted = false;
        try {
          for (const [index, file] of input.files.entries()) {
            check();
            await write(staging, String(index), file.blob);
          }
          let persistent = false;
          try {
            persistent = await requestPersistence();
          } catch {
            // Best effort: storage can still be used but the browser may evict it.
          }
          check();
          const record: PackRecord = {
            version: 1,
            packId: input.packId,
            revision,
            ...(input.edition === undefined ? {} : { edition: input.edition }),
            provenance: input.provenance,
            importedAt: (deps.now?.() ?? new Date()).toISOString(),
            persistent,
            files: input.files.map(({ path, blob }, index) => ({ path, size: blob.size, entry: String(index) })),
          };
          const recordJson = JSON.stringify(record);
          if (new Blob([recordJson]).size > 8 * 1024 * 1024) throw new Error('Data pack record is too large');
          // createWritable commits its changes on close, leaving the old pointer intact on failure.
          pointerAttempted = true;
          await write(pack, POINTER, recordJson, check);
          committed = true;
          return info(record);
        } finally {
          if (!committed) {
            let discard = !pointerAttempted;
            if (pointerAttempted) {
              // A rejected close can have an uncertain outcome. Never remove the staged files if the pointer
              // may have committed to them; that would turn a recoverable error into a damaged pack.
              try {
                const pointer = await fileHandle(pack, POINTER);
                if (!pointer) discard = true;
                else if (!previousPointer && (await pointer.getFile()).size === 0) {
                  await pack.removeEntry(POINTER);
                  discard = true;
                } else {
                  const current = await readRecord(pack, input.packId);
                  discard = current?.revision !== revision;
                }
              } catch {
                // Keep the files if the pointer itself cannot be read.
              }
            }
            if (discard) await pack.removeEntry(`r-${revision}`, { recursive: true }).catch(() => undefined);
          }
        }
      });
    },

    async getPack(packId: string): Promise<OwnedDataPack | undefined> {
      validatePackId(packId);
      return withAccount(async (account, check) => {
        const user = await findAccount(account);
        const pack = user && (await directory(user, `p-${packId}`));
        const record = pack && (await readRecord(pack, packId));
        if (!pack || !record) return undefined;
        const revision = await directory(pack, `r-${record.revision}`);
        if (!revision) throw new Error('Stored data pack is damaged');
        const files: OwnedDataFile[] = [];
        for (const entry of record.files) {
          check();
          const handle = await fileHandle(revision, entry.entry);
          if (!handle) throw new Error('Stored data pack is damaged');
          const blob = await handle.getFile();
          if (blob.size !== entry.size) throw new Error('Stored data pack is damaged');
          files.push({ path: entry.path, blob });
        }
        return { info: info(record), files };
      });
    },

    async listPacks(): Promise<OwnedDataPackInfo[]> {
      return withAccount(async (account, check) => {
        const user = await findAccount(account);
        if (!user) return [];
        const records: OwnedDataPackInfo[] = [];
        for await (const entry of user.values()) {
          check();
          if (entry.kind !== 'directory' || !entry.name.startsWith('p-')) continue;
          const packId = entry.name.slice(2);
          if (!PACK_ID.test(packId)) continue;
          const record = await readRecord(entry, packId);
          if (record) records.push(info(record));
        }
        return records.sort((a, b) => a.packId.localeCompare(b.packId));
      });
    },

    async deletePack(packId: string): Promise<void> {
      validatePackId(packId);
      return withAccount(async (account, check) => {
        const user = await findAccount(account);
        check();
        if (user)
          await user.removeEntry(`p-${packId}`, { recursive: true }).catch((error: unknown) => {
            if (!isMissing(error)) throw error;
          });
      });
    },

    async deleteAll(): Promise<void> {
      return withAccount(async (account, check) => {
        const base = await directory(await getRoot(), BASE);
        check();
        if (base)
          await base.removeEntry(account, { recursive: true }).catch((error: unknown) => {
            if (!isMissing(error)) throw error;
          });
      });
    },
  };
}
