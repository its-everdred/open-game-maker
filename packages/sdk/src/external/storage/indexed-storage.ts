import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';

import { decodeStoredValue, encodeStoredValue, utf8Bytes, type StoredValue } from './record-value.js';

export type ExternalIndexedKey = string | number;
export interface ExternalIndexedConfig {
  name: string;
  version: number;
  stores: readonly { name: string; keys: readonly ExternalIndexedKey[] }[];
}
export type IndexedEntry = readonly [store: string, key: ExternalIndexedKey, value: StoredValue];

type RecordSize = { entry: IndexedEntry; size: number };
type Change = { id: string; value?: RecordSize };
type PendingWrite = { changes: Change[]; bytes: number };
type PendingTransaction = {
  applied: Map<string, Change>;
  outstanding: Set<PendingWrite>;
  settled: Promise<void>;
};

const recordId = (store: string, key: ExternalIndexedKey) => JSON.stringify([store, key]);
const quotaError = () => new DOMException('Imported IndexedDB quota exceeded', 'QuotaExceededError');

function completion(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.addEventListener('complete', () => resolve(), { once: true });
    transaction.addEventListener(
      'abort',
      () => reject(transaction.error ?? new DOMException('Transaction aborted', 'AbortError')),
      {
        once: true,
      },
    );
  });
}

export function createIndexedStorage(config: ExternalIndexedConfig, byteLimit: number, entryLimit: number) {
  const { name: databaseName, version: databaseVersion } = config;
  const factory = new IDBFactory();
  const rawOpen = factory.open.bind(factory);
  const connections = new Set<IDBDatabase>();
  const declared = new Map(config.stores.map(({ name, keys }) => [name, new Set(keys)]));
  const committed = new Map<string, RecordSize>();
  const pending = new Map<IDBTransaction, PendingTransaction>();
  let pendingBytes = 0;
  let disposed = false;
  let restoring = false;

  function validateKey(store: string, key: unknown): asserts key is ExternalIndexedKey {
    if ((typeof key !== 'string' && typeof key !== 'number') || !declared.get(store)?.has(key)) {
      throw new DOMException('Undeclared imported IndexedDB key', 'DataError');
    }
  }

  function apply(records: Map<string, RecordSize>, changes: Iterable<Change>) {
    for (const { id, value } of changes) {
      if (value) records.set(id, value);
      else records.delete(id);
    }
  }

  function verify(records: Map<string, RecordSize>) {
    const count = records.size;
    const size = [...records.values()].reduce((total, record) => total + record.size, count ? count + 1 : 0);
    if (count > entryLimit || size > byteLimit) throw quotaError();
  }

  function queue<T>(transaction: IDBTransaction, changes: Change[], request: () => IDBRequest<T>) {
    const state = pending.get(transaction);
    if (!state) throw new DOMException('IndexedDB write has no active scoped transaction', 'TransactionInactiveError');
    const expected = new Map(committed);
    apply(expected, state.applied.values());
    for (const write of state.outstanding) apply(expected, write.changes);
    apply(expected, changes);
    // Transactions on disjoint stores can both commit. Reserve positive changes without relying on deletes.
    function reserve(candidate: Iterable<Change>) {
      for (const { id, value } of candidate) {
        if (value && value.size > (expected.get(id)?.size ?? 0)) expected.set(id, value);
      }
    }
    for (const [other, queued] of pending) {
      if (other === transaction) continue;
      reserve(queued.applied.values());
      for (const write of queued.outstanding) reserve(write.changes);
    }
    verify(expected);
    // Bound retained request buffers across the entire frame, including queued transactions on the same store.
    const bytes = changes.reduce((total, change) => total + (change.value?.size ?? 0), 0);
    if (pendingBytes + bytes > byteLimit) throw quotaError();
    const result = request();
    const write = { changes, bytes };
    state.outstanding.add(write);
    pendingBytes += bytes;
    const release = () => {
      if (state.outstanding.delete(write)) pendingBytes -= bytes;
    };
    result.addEventListener(
      'success',
      () => {
        release();
        for (const change of changes) state.applied.set(change.id, change);
      },
      { once: true },
    );
    result.addEventListener('error', release, { once: true });
    return result;
  }

  function scope(transaction: IDBTransaction) {
    const objectStore = transaction.objectStore.bind(transaction);
    const targets = new Map<string, IDBObjectStore>();
    transaction.objectStore = (name) => {
      const previous = targets.get(name);
      if (previous) return previous;
      const store = objectStore(name);
      const add = store.add.bind(store);
      const put = store.put.bind(store);
      const remove = store.delete.bind(store);
      const clear = store.clear.bind(store);
      function write(input: unknown, key: IDBValidKey | undefined, method: typeof add) {
        validateKey(name, key);
        const encoded = encodeStoredValue(input, byteLimit);
        const entry = [name, key, encoded] as const;
        const value = { entry, size: utf8Bytes(JSON.stringify(entry)) };
        return queue(transaction, [{ id: recordId(name, key), value }], () => method(decodeStoredValue(encoded), key));
      }
      store.add = (input, key) => write(input, key, add);
      store.put = (input, key) => write(input, key, put);
      store.delete = (key) => {
        validateKey(name, key);
        return queue(transaction, [{ id: recordId(name, key) }], () => remove(key));
      };
      store.clear = () =>
        queue(
          transaction,
          [...declared.get(name)!].map((key) => ({ id: recordId(name, key) })),
          clear,
        );
      function requireReadonlyCursor(): never {
        throw new DOMException('Use a readonly cursor in imported IndexedDB', 'NotSupportedError');
      }
      store.openCursor = requireReadonlyCursor;
      store.openKeyCursor = requireReadonlyCursor;
      targets.set(name, store);
      return store;
    };
  }

  function adopt(database: IDBDatabase) {
    if (disposed) {
      database.close();
      return;
    }
    connections.add(database);
    const close = database.close.bind(database);
    const transaction = database.transaction.bind(database);
    database.close = () => {
      connections.delete(database);
      close();
    };
    database.transaction = (names, mode, options) => {
      if (disposed || restoring) throw new DOMException('Imported IndexedDB is unavailable', 'InvalidStateError');
      const active = transaction(names, mode, options);
      if (active.mode !== 'readwrite') return active;
      const applied = new Map<string, Change>();
      const outstanding = new Set<PendingWrite>();
      const settled = completion(active)
        .then(
          () => {
            if (!disposed) apply(committed, applied.values());
          },
          () => undefined,
        )
        .finally(() => {
          pending.delete(active);
          for (const write of outstanding) pendingBytes -= write.bytes;
          outstanding.clear();
        });
      pending.set(active, { applied, outstanding, settled });
      scope(active);
      return active;
    };
  }

  const database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = rawOpen(databaseName, databaseVersion);
    request.addEventListener('upgradeneeded', () => {
      for (const store of declared.keys()) request.result.createObjectStore(store);
    });
    request.addEventListener('error', () => reject(request.error), { once: true });
    request.addEventListener(
      'success',
      () => {
        if (disposed) request.result.close();
        resolve(request.result);
      },
      { once: true },
    );
  });
  void database.catch(() => undefined);

  factory.open = (name, version) => {
    if (disposed) throw new DOMException('Imported IndexedDB is unavailable', 'InvalidStateError');
    if (name !== databaseName || (version !== undefined && version !== databaseVersion)) {
      throw new DOMException('Undeclared imported IndexedDB database or version', 'VersionError');
    }
    const request = rawOpen(databaseName, databaseVersion);
    request.addEventListener('success', () => adopt(request.result), { once: true });
    return request;
  };
  factory.deleteDatabase = () => {
    throw new DOMException('Clear declared stores within a transaction', 'NotSupportedError');
  };

  function waitForWrites() {
    return Promise.all([...pending.values()].map((state) => state.settled));
  }

  return {
    factory,
    keyRange: IDBKeyRange,
    canCapture: () => pending.size === 0 && !restoring,
    async entries() {
      await database;
      await waitForWrites();
      return [...committed.keys()].sort().map((key) => committed.get(key)!.entry);
    },
    prepare(entries: readonly IndexedEntry[]) {
      const records = new Map<string, RecordSize>();
      const decoded = entries.map((entry) => {
        const [store, key, value] = entry;
        validateKey(store, key);
        const id = recordId(store, key);
        if (records.has(id)) throw new Error('Duplicate imported IndexedDB record');
        records.set(id, { entry, size: utf8Bytes(JSON.stringify(entry)) });
        return { store, key, value: decodeStoredValue(value) };
      });
      verify(records);
      return async () => {
        restoring = true;
        try {
          const db = await database;
          await waitForWrites();
          if (disposed) throw new Error('Imported IndexedDB is disposed');
          const transaction = db.transaction([...declared.keys()], 'readwrite');
          const completed = completion(transaction);
          try {
            for (const store of declared.keys()) transaction.objectStore(store).clear();
            for (const entry of decoded) transaction.objectStore(entry.store).put(entry.value, entry.key);
          } catch (error) {
            transaction.abort();
            await completed.catch(() => undefined);
            throw error;
          }
          await completed;
          committed.clear();
          for (const [id, record] of records) committed.set(id, record);
        } finally {
          restoring = false;
        }
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const transaction of pending.keys()) {
        try {
          transaction.abort();
        } catch (error) {
          if (!(error instanceof DOMException) || error.name !== 'InvalidStateError') throw error;
        }
      }
      for (const connection of connections) connection.close();
      void database.then(
        (db) => db.close(),
        () => undefined,
      );
      committed.clear();
    },
  };
}
