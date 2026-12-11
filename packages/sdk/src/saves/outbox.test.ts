import 'fake-indexeddb/auto';
import { openDB } from 'idb';

import { afterEach, describe, expect, it } from 'vitest';

import { Outbox } from './outbox.js';

const databases: string[] = [];
const databaseName = () => {
  const name = `ogm-saves-test-${crypto.randomUUID()}`;
  databases.push(name);
  return name;
};

afterEach(async () => {
  await Promise.all(databases.splice(0).map((name) => Outbox.deleteDatabase(name)));
});

describe('save outbox', () => {
  it('indexes previously scoped queued saves when upgrading the database', async () => {
    const name = databaseName();
    const previous = await openDB(name, 1, {
      upgrade(db) {
        db.createObjectStore('pending', { keyPath: 'key' });
        db.createObjectStore('copies', { keyPath: 'key' });
      },
    });
    await previous.put('pending', {
      key: 'saved',
      userId: 'u1',
      gameId: 'g1',
      slotId: 'auto',
      headers: { 'x-save-branch': 'main' },
      body: new Uint8Array([1]),
      attempts: 0,
      nextAttemptAt: 0,
      createdAt: 1,
    });
    previous.close();
    const outbox = await Outbox.open(name);
    expect((await outbox.pending({ userId: 'u1', gameId: 'g1', branchId: 'main' })).map((entry) => entry.key)).toEqual([
      'saved',
    ]);
    outbox.close();
  });
  it('reads the requested account and branch and looks up dependent uploads by key', async () => {
    const name = databaseName();
    const outbox = await Outbox.open(name);
    const base = {
      userId: 'u1',
      gameId: 'g1',
      branchId: 'main',
      slotId: 'auto' as const,
      body: new Uint8Array([1]),
      attempts: 0,
      nextAttemptAt: 0,
      createdAt: 1,
      headers: { 'x-save-branch': 'main' },
    };
    await outbox.enqueue({ ...base, key: 'first' });
    await outbox.enqueue({ ...base, key: 'second', predecessorKey: 'first' });
    await outbox.enqueue({ ...base, key: 'other', userId: 'u2' });
    expect((await outbox.pending({ userId: 'u1', gameId: 'g1', branchId: 'main' })).map((entry) => entry.key)).toEqual([
      'first',
      'second',
    ]);
    expect((await outbox.successors('first')).map((entry) => entry.key)).toEqual(['second']);
    expect((await outbox.getPending('second'))?.predecessorKey).toBe('first');
    outbox.close();
  });
  it('persists pending uploads across a simulated reload', async () => {
    const name = databaseName();
    const first = await Outbox.open(name);
    await first.enqueue({
      key: 'device:1',
      userId: 'user',
      gameId: 'game',
      slotId: 'auto',
      headers: { test: 'header' },
      body: new Uint8Array([1, 2, 3]),
      attempts: 0,
      nextAttemptAt: 0,
      createdAt: 1,
    });
    first.close();

    const reloaded = await Outbox.open(name);
    const pending = await reloaded.pending();
    reloaded.close();
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ key: 'device:1' });
    expect(Array.from(pending[0]?.body ?? [])).toEqual([1, 2, 3]);
  });
});
