import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type SaveSlotId = 'auto' | '1' | '2' | '3';
export type OutboxScope = { userId: string; gameId: string; branchId: string };

export type OutboxEntry = {
  key: string;
  userId: string;
  branchId?: string;
  tabId?: string;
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
};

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

  /** Swap only after the replacement has been stored, in one transaction. */
  async replacePending(key: string, entry: OutboxEntry): Promise<void> {
    const transaction = this.database.transaction('pending', 'readwrite');
    await transaction.store.put(entry);
    await transaction.store.delete(key);
    await transaction.done;
  }

  async pending(scope?: OutboxScope): Promise<OutboxEntry[]> {
    const entries = scope
      ? await this.database.getAllFromIndex('pending', 'scope', [scope.userId, scope.gameId, scope.branchId])
      : await this.database.getAll('pending');
    return entries.sort((left, right) => left.createdAt - right.createdAt);
  }

  async getPending(key: string): Promise<OutboxEntry | undefined> {
    return this.database.get('pending', key);
  }

  async successors(key: string): Promise<OutboxEntry[]> {
    return this.database.getAllFromIndex('pending', 'predecessor', key);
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
