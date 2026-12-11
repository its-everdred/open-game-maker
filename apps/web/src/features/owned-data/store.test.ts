// @vitest-environment node
import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createOwnedDataStore, type OwnedDataStoreDependencies } from './store';

type Node = Directory | FileEntry;
type Failures = { writeName?: string; closeName?: string; onGetFile?: () => void; onWrite?: (name: string) => void };

class FileEntry {
  readonly kind = 'file' as const;
  data = new Blob([]);
  constructor(
    readonly name: string,
    private readonly failures: Failures,
  ) {}
  async getFile() {
    this.failures.onGetFile?.();
    return new File([this.data], this.name);
  }
  async createWritable() {
    let pending = new Blob([]);
    return {
      write: async (data: Blob | string) => {
        if (this.failures.writeName === this.name) {
          this.failures.writeName = undefined;
          throw new DOMException('quota exceeded', 'QuotaExceededError');
        }
        this.failures.onWrite?.(this.name);
        pending = new Blob([data]);
      },
      close: async () => {
        this.data = pending;
        if (this.failures.closeName === this.name) {
          this.failures.closeName = undefined;
          throw new DOMException('commit outcome unknown', 'UnknownError');
        }
      },
      abort: async () => undefined,
    };
  }
}

class Directory {
  readonly kind = 'directory' as const;
  readonly entries = new Map<string, Node>();
  constructor(
    readonly name: string,
    readonly failures: Failures,
  ) {}
  async getDirectoryHandle(name: string, options?: { create?: boolean }) {
    const entry = this.entries.get(name);
    if (entry instanceof Directory) return entry;
    if (entry) throw new DOMException('wrong type', 'TypeMismatchError');
    if (!options?.create) throw new DOMException('not found', 'NotFoundError');
    const next = new Directory(name, this.failures);
    this.entries.set(name, next);
    return next;
  }
  async getFileHandle(name: string, options?: { create?: boolean }) {
    const entry = this.entries.get(name);
    if (entry instanceof FileEntry) return entry;
    if (entry) throw new DOMException('wrong type', 'TypeMismatchError');
    if (!options?.create) throw new DOMException('not found', 'NotFoundError');
    const next = new FileEntry(name, this.failures);
    this.entries.set(name, next);
    return next;
  }
  async removeEntry(name: string) {
    if (!this.entries.delete(name)) throw new DOMException('not found', 'NotFoundError');
  }
  async *values() {
    yield* this.entries.values();
  }
}

function fixture() {
  const failures: Failures = {};
  const root = new Directory('root', failures);
  const queues = new Map<string, Promise<void>>();
  let userId: string | undefined = 'alice';
  let sessionId: string | undefined = 'session-alice';
  let revision = 0;
  const persist = vi.fn(async () => true);
  const deps: OwnedDataStoreDependencies = {
    currentUserId: () => userId,
    currentSessionId: () => sessionId,
    getRoot: async () => root as unknown as FileSystemDirectoryHandle,
    requestPersistence: persist,
    randomId: () => `revision-${++revision}`,
    lock: async <T>(name: string, operation: () => Promise<T>) => {
      const previous = queues.get(name) ?? Promise.resolve();
      let release!: () => void;
      const next = new Promise<void>((resolve) => (release = resolve));
      queues.set(name, next);
      await previous;
      try {
        return await operation();
      } finally {
        release();
      }
    },
  };
  return {
    store: createOwnedDataStore(deps),
    root,
    failures,
    persist,
    setUser: (value?: string) => {
      userId = value;
      sessionId = value && `session-${value}`;
    },
    renewSession: () => (sessionId = 'replacement-session'),
  };
}

const pack = (contents = 'invented bytes') => ({
  packId: 'example',
  edition: 'edition-one',
  provenance: 'player-confirmed' as const,
  requiredPaths: ['Data/marker.dat'],
  files: [
    { path: 'Data/marker.dat', blob: new Blob([contents]) },
    { path: 'Data/extra.dat', blob: new Blob(['synthetic extra']) },
  ],
});

beforeEach(() => vi.stubGlobal('crypto', webcrypto));

describe('player-owned data store', () => {
  it('stores files locally, lists them per account and deletes only that account’s pack', async () => {
    const f = fixture();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const info = await f.store.importPack(pack());
    expect(info).toMatchObject({
      packId: 'example',
      edition: 'edition-one',
      provenance: 'player-confirmed',
      persistent: true,
    });
    expect(f.persist).toHaveBeenCalledOnce();
    expect((await f.store.getPack('example'))?.files.map((file) => file.path)).toEqual([
      'Data/marker.dat',
      'Data/extra.dat',
    ]);
    expect(await (await f.store.getPack('example'))!.files[0]!.blob.text()).toBe('invented bytes');
    expect(await f.store.listPacks()).toHaveLength(1);

    f.setUser('bob');
    expect(await f.store.getPack('example')).toBeUndefined();
    expect(await f.store.listPacks()).toEqual([]);
    await f.store.importPack(pack('bob bytes'));
    await f.store.deleteAll();
    f.setUser('alice');
    expect(await (await f.store.getPack('example'))!.files[0]!.blob.text()).toBe('invented bytes');
    await f.store.deletePack('example');
    expect(await f.store.getPack('example')).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('rejects unsafe paths, missing markers, duplicate names and missing ownership before storing anything', async () => {
    const { store, root } = fixture();
    await expect(
      store.importPack({ ...pack(), files: [{ path: '../marker', blob: new Blob(['x']) }] }),
    ).rejects.toThrow();
    await expect(store.importPack({ ...pack(), requiredPaths: ['not-present'] })).rejects.toThrow();
    await expect(store.importPack({ ...pack(), files: [pack().files[0]!, pack().files[0]!] })).rejects.toThrow();
    await expect(
      store.importPack({ ...pack(), files: [pack().files[0]!, { path: 'Data', blob: new Blob(['x']) }] }),
    ).rejects.toThrow();
    await expect(
      store.importPack({ ...pack(), files: [pack().files[0]!, { path: 'data', blob: new Blob(['x']) }] }),
    ).rejects.toThrow();
    for (const segment of [
      '__proto__',
      'constructor',
      'prototype',
      'CONSTRUCTOR',
      'toString',
      'valueOf',
      'hasOwnProperty',
    ]) {
      await expect(
        store.importPack({
          ...pack(),
          files: [...pack().files, { path: `Data/${segment}/value`, blob: new Blob(['x']) }],
        }),
      ).rejects.toThrow();
    }
    await expect(
      store.importPack({ ...pack(), files: [pack().files[0]!, { path: 'data/MARKER.dat', blob: new Blob(['x']) }] }),
    ).rejects.toThrow();
    await expect(
      store.importPack({
        ...pack(),
        files: [
          ...pack().files,
          { path: 'Data/é.txt', blob: new Blob(['x']) },
          { path: 'data/é.TXT', blob: new Blob(['x']) },
        ],
      }),
    ).rejects.toThrow();
    await expect(
      store.importPack({
        ...pack(),
        files: [...pack().files, { path: `${'a'.repeat(250)}/longer`, blob: new Blob(['x']) }],
      }),
    ).rejects.toThrow();
    await expect(store.importPack({ ...pack(), provenance: '' as 'player-confirmed' })).rejects.toThrow();
    await expect(store.importPack({ ...pack(), packId: '../other' })).rejects.toThrow();
    expect(root.entries.size).toBe(0);
  });

  it('leaves the previous committed pack intact when a replacement fails', async () => {
    const f = fixture();
    await f.store.importPack(pack('before'));
    f.failures.writeName = 'manifest.json';
    await expect(f.store.importPack(pack('after'))).rejects.toThrow();
    expect(await (await f.store.getPack('example'))!.files[0]!.blob.text()).toBe('before');
  });

  it('retains committed files if a pointer close reports an uncertain result', async () => {
    const f = fixture();
    await f.store.importPack(pack('before'));
    f.failures.closeName = 'manifest.json';
    await expect(f.store.importPack(pack('after'))).rejects.toThrow();
    expect(await (await f.store.getPack('example'))!.files[0]!.blob.text()).toBe('after');
  });

  it('serializes simultaneous replacements and never combines their files', async () => {
    const f = fixture();
    const first = pack('one');
    const second = pack('two');
    second.files[1] = { path: 'Data/extra.dat', blob: new Blob(['two extra']) };
    await Promise.all([f.store.importPack(first), f.store.importPack(second)]);
    const result = (await f.store.getPack('example'))!;
    expect(await result.files[0]!.blob.text()).toBe('two');
    expect(await result.files[1]!.blob.text()).toBe('two extra');
  });

  it('copies the validated file list before asynchronous storage begins', async () => {
    const f = fixture();
    const selected = pack();
    const importing = f.store.importPack(selected);
    selected.files[0] = { path: '../escape', blob: new Blob(['changed']) };
    await importing;
    const loaded = (await f.store.getPack('example'))!;
    expect(loaded.files[0]!.path).toBe('Data/marker.dat');
    expect(await loaded.files[0]!.blob.text()).toBe('invented bytes');
  });

  it('does not return the previous account’s files when the session changes during a read', async () => {
    const f = fixture();
    await f.store.importPack(pack());
    f.failures.onGetFile = () => f.setUser('bob');
    await expect(f.store.getPack('example')).rejects.toThrow(/session/i);
    expect(await f.store.getPack('example')).toBeUndefined();
  });

  it('does not replace a committed pack if the session changes while importing', async () => {
    const f = fixture();
    await f.store.importPack(pack('before'));
    f.failures.onWrite = () => f.setUser('bob');
    await expect(f.store.importPack(pack('after'))).rejects.toThrow(/session/i);
    f.failures.onWrite = undefined;
    f.setUser('alice');
    expect(await (await f.store.getPack('example'))!.files[0]!.blob.text()).toBe('before');
  });

  it('aborts before committing if the account changes during the pointer write', async () => {
    const f = fixture();
    await f.store.importPack(pack('before'));
    f.failures.onWrite = (name) => {
      if (name === 'manifest.json') f.setUser('bob');
    };
    await expect(f.store.importPack(pack('after'))).rejects.toThrow(/session/i);
    f.failures.onWrite = undefined;
    f.setUser('alice');
    expect(await (await f.store.getPack('example'))!.files[0]!.blob.text()).toBe('before');
  });

  it('rejects an in-flight read after the same account signs in with a new session', async () => {
    const f = fixture();
    await f.store.importPack(pack());
    f.failures.onGetFile = () => f.renewSession();
    await expect(f.store.getPack('example')).rejects.toThrow(/session/i);
  });

  it('rejects a stored record with paths that collide after normalization', async () => {
    const f = fixture();
    await f.store.importPack(pack());
    const base = f.root.entries.get('ogm-owned-data-v1') as Directory;
    const account = [...base.entries.values()][0] as Directory;
    const stored = account.entries.get('p-example') as Directory;
    const pointer = stored.entries.get('manifest.json') as FileEntry;
    const record = JSON.parse(await pointer.data.text()) as { files: { path: string }[] };
    record.files[1]!.path = 'data/MARKER.dat';
    pointer.data = new Blob([JSON.stringify(record)]);
    await expect(f.store.getPack('example')).rejects.toThrow(/damaged/i);
  });

  it('requires a signed-in user and reports denied persistence without losing data', async () => {
    const f = fixture();
    f.persist.mockResolvedValueOnce(false);
    expect((await f.store.importPack(pack())).persistent).toBe(false);
    expect(await f.store.getPack('example')).toBeDefined();
    f.setUser();
    await expect(f.store.listPacks()).rejects.toThrow(/sign in/i);
  });
});
