import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type SaveSlotId = 'auto' | '1' | '2' | '3';
export type OutboxScope = { userId: string; gameId: string; branchId: string };

export type OutboxEntry = {
  key: string;
  userId: string;
  branchId?: string;
  tabId?: string;
  writerId?: string;
  predecessorKey?: string;
  gameId: string;
  slotId: SaveSlotId;
  headers: Record<string, string>;
  body: Uint8Array;
  hidden?: boolean;
  attempts: number;
  nextAttemptAt: number;
  createdAt: number;
};

export type LocalSaveCopy = {
  key: string;
  userId: string;
  branchId?: string;
  headers: Record<string, string>;
  gameId: string;
  slotId: SaveSlotId;
  label: string;
  body: Uint8Array;
  createdAt: number;
  kind?: 'cache';
  /** Pending snapshot that produced this acknowledged cloud revision. */
  sourceKey?: string;
};

export type LegacySaveRecord = Omit<OutboxEntry, 'userId'> | Omit<LocalSaveCopy, 'userId' | 'headers'>;

export function cachedSaveKey(scope: OutboxScope, slotId: SaveSlotId): string {
  return JSON.stringify(['cached', scope.userId, scope.gameId, scope.branchId, slotId]);
}

interface SavesDatabase extends DBSchema {
  pending: { key: string; value: OutboxEntry; indexes: { scope: [string, string, string]; predecessor: string } };
  copies: { key: string; value: LocalSaveCopy; indexes: { scope: [string, string, string] } };
}

export class Outbox {
  private constructor(
    readonly name: string,
    private readonly database: IDBPDatabase<SavesDatabase>,
  ) {}

  static async open(name = 'ogm-saves'): Promise<Outbox> {
    const database = await openDB<SavesDatabase>(name, 2, {
      upgrade(db, _old, _new, transaction) {
        const pending = db.objectStoreNames.contains('pending')
          ? transaction.objectStore('pending')
          : db.createObjectStore('pending', { keyPath: 'key' });
        const copies = db.objectStoreNames.contains('copies')
          ? transaction.objectStore('copies')
          : db.createObjectStore('copies', { keyPath: 'key' });
        if (!pending.indexNames.contains('scope')) pending.createIndex('scope', ['userId', 'gameId', 'branchId']);
        if (!pending.indexNames.contains('predecessor')) pending.createIndex('predecessor', 'predecessorKey');
        if (!copies.indexNames.contains('scope')) copies.createIndex('scope', ['userId', 'gameId', 'branchId']);
        // Existing scoped entries used the header before branch became an indexed field.
        const abort = () => {
          try {
            transaction.abort();
          } catch {
            /* already aborted */
          }
        };
        void (async () => {
          let cursor = await pending.openCursor();
          while (cursor) {
            const value = cursor.value;
            const branchId = value.headers?.['x-save-branch'];
            if (!value.branchId && typeof value.userId === 'string' && branchId)
              await cursor.update({ ...value, branchId });
            cursor = await cursor.continue();
          }
        })().catch(abort);
        void (async () => {
          let cursor = await copies.openCursor();
          while (cursor) {
            const value = cursor.value;
            const branchId = value.headers?.['x-save-branch'];
            if (!value.branchId && typeof value.userId === 'string' && branchId)
              await cursor.update({ ...value, branchId });
            cursor = await cursor.continue();
          }
        })().catch(abort);
      },
    });
    return new Outbox(name, database);
  }

  static async deleteDatabase(name = 'ogm-saves'): Promise<void> {
    await deleteDB(name);
  }

  async enqueue(entry: OutboxEntry): Promise<void> {
    await this.database.put('pending', entry);
  }

  /** Queue a snapshot atomically with any acknowledgement from another client. */
  async queue(
    entry: OutboxEntry,
    scope: OutboxScope,
    restoredKey: string | undefined,
    lineage: ReadonlySet<string>,
    sending: ReadonlySet<string>,
    advanceHead: boolean,
  ): Promise<{ prior: boolean; replacedKey?: string; acknowledgedRevision?: number }> {
    const transaction = this.database.transaction(['pending', 'copies'], 'readwrite');
    const pending = transaction.objectStore('pending');
    const cached = await transaction.objectStore('copies').get(cachedSaveKey(scope, entry.slotId));
    const revision = Number(cached?.headers['if-match']);
    const baseline = Number(entry.headers['if-match']);
    let acknowledgedRevision: number | undefined;
    if (
      advanceHead &&
      cached?.sourceKey &&
      lineage.has(cached.sourceKey) &&
      Number.isSafeInteger(revision) &&
      revision > baseline
    ) {
      entry.headers['if-match'] = String(revision);
      if (entry.headers['x-save-reason'] === 'migration') entry.headers['x-save-migrated-from'] = String(revision);
      acknowledgedRevision = revision;
    }
    const prior = (await pending.index('scope').getAll([scope.userId, scope.gameId, scope.branchId]))
      .filter((candidate) => candidate.slotId === entry.slotId)
      .sort((left, right) => left.createdAt - right.createdAt)
      .at(-1);
    if (prior && entry.createdAt <= prior.createdAt) entry.createdAt = prior.createdAt + 1;
    const sameChain =
      prior &&
      (prior.writerId === entry.writerId || restoredKey === prior.key) &&
      prior.headers['if-match'] === entry.headers['if-match'];
    if (sameChain) entry.predecessorKey = prior.key;
    const replace =
      sameChain &&
      prior.predecessorKey &&
      prior.attempts === 0 &&
      !sending.has(prior.key) &&
      prior.headers['x-save-reason'] !== 'migration' &&
      entry.headers['x-save-reason'] !== 'migration' &&
      ['x-save-schema', 'x-save-build', 'x-save-format'].every((key) => prior.headers[key] === entry.headers[key]) &&
      (await pending.index('predecessor').count(prior.key)) === 0;
    if (replace) entry.predecessorKey = prior.predecessorKey;
    await pending.put(entry);
    if (replace) await pending.delete(prior.key);
    await transaction.done;
    return {
      prior: prior !== undefined,
      ...(replace ? { replacedKey: prior.key } : {}),
      ...(acknowledgedRevision === undefined ? {} : { acknowledgedRevision }),
    };
  }

  async pending(scope?: OutboxScope): Promise<OutboxEntry[]> {
    const entries = scope
      ? await this.database.getAllFromIndex('pending', 'scope', [scope.userId, scope.gameId, scope.branchId])
      : await this.database.getAll('pending');
    return entries.sort((left, right) => left.createdAt - right.createdAt);
  }

  /** Unattributed pre-account outbox records, for explicit export or account attribution by the host. */
  async legacyRecords(): Promise<LegacySaveRecord[]> {
    const [pending, copies] = await Promise.all([this.database.getAll('pending'), this.database.getAll('copies')]);
    return [...pending, ...copies].filter((record) => typeof record.userId !== 'string');
  }

  async getPending(key: string): Promise<OutboxEntry | undefined> {
    return this.database.get('pending', key);
  }

  async successors(key: string): Promise<OutboxEntry[]> {
    return this.database.getAllFromIndex('pending', 'predecessor', key);
  }

  /** Commit a cloud acknowledgement and its dependent head updates atomically. */
  async acknowledge(entry: OutboxEntry, revision: number): Promise<void> {
    const transaction = this.database.transaction(['pending', 'copies'], 'readwrite');
    try {
      const pending = transaction.objectStore('pending');
      const copies = transaction.objectStore('copies');
      for (const next of await pending.index('predecessor').getAll(entry.key)) {
        if (
          next.userId !== entry.userId ||
          next.gameId !== entry.gameId ||
          next.branchId !== entry.branchId ||
          next.slotId !== entry.slotId
        )
          continue;
        next.headers['if-match'] = String(revision);
        if (next.headers['x-save-reason'] === 'migration') next.headers['x-save-migrated-from'] = String(revision);
        delete next.predecessorKey;
        await pending.put(next);
      }
      if (entry.branchId) {
        const key = cachedSaveKey(
          { userId: entry.userId, gameId: entry.gameId, branchId: entry.branchId },
          entry.slotId,
        );
        const previous = await copies.get(key);
        if (!previous || Number(previous.headers['if-match']) <= revision) {
          await copies.put({
            ...entry,
            key,
            kind: 'cache',
            sourceKey: entry.key,
            label: '',
            headers: { ...entry.headers, 'if-match': String(revision) },
          });
        }
      }
      await pending.delete(entry.key);
      await transaction.done;
    } catch (error) {
      try {
        transaction.abort();
      } catch {
        /* already aborted */
      }
      await transaction.done.catch(() => undefined);
      throw error;
    }
  }

  /** Cache only a newer cloud revision; a slow read cannot replace a newer acknowledgement. */
  async cacheSnapshot(copy: LocalSaveCopy): Promise<void> {
    const transaction = this.database.transaction('copies', 'readwrite');
    const previous = await transaction.store.get(copy.key);
    if (!previous || Number(previous.headers['if-match']) <= Number(copy.headers['if-match'])) {
      const sameRevision = previous && previous.headers['if-match'] === copy.headers['if-match'];
      await transaction.store.put(sameRevision ? { ...copy, sourceKey: previous.sourceKey } : copy);
    }
    await transaction.done;
  }

  async recordConflict(entryKey: string, copy: LocalSaveCopy): Promise<void> {
    const transaction = this.database.transaction(['pending', 'copies'], 'readwrite');
    await transaction.objectStore('copies').put(copy);
    await transaction.objectStore('pending').delete(entryKey);
    await transaction.done;
  }

  async remove(key: string): Promise<void> {
    await this.database.delete('pending', key);
  }

  async keepLocalCopy(copy: LocalSaveCopy): Promise<void> {
    await this.database.put('copies', copy);
  }

  async localCopies(scope?: OutboxScope): Promise<LocalSaveCopy[]> {
    const copies = scope
      ? await this.database.getAllFromIndex('copies', 'scope', [scope.userId, scope.gameId, scope.branchId])
      : await this.database.getAll('copies');
    return copies.sort((left, right) => left.createdAt - right.createdAt);
  }

  async removeLocalCopy(key: string): Promise<void> {
    await this.database.delete('copies', key);
  }

  close(): void {
    this.database.close();
  }
}
