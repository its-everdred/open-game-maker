import 'fake-indexeddb/auto';
import { gzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';

import { SaveClient } from './client.js';
import { Outbox } from './outbox.js';

it('uploads consecutive offline saves from the same tab in order after reconnecting', async () => {
  const name = `save-chain-${crypto.randomUUID()}`;
  const outbox = await Outbox.open(name);
  let online = false;
  let head = 0;
  const fetch = vi.fn(async (_path: RequestInfo | URL, init?: RequestInit) => {
    if (!online) throw new TypeError('offline');
    const headers = init?.headers as Record<string, string>;
    if (Number(headers['if-match']) !== head) return Response.json({ headRevision: head }, { status: 409 });
    return Response.json({ revision: ++head });
  });
  const client = new SaveClient({
    baseUrl: '/api/v1',
    userId: 'u_one',
    gameId: 'g_one',
    deviceId: 'device_one',
    tabId: 'tab_one',
    branchId: 'b_one',
    buildId: 'build_one',
    outbox,
    fetch: fetch as typeof globalThis.fetch,
    onlineTarget: new EventTarget(),
    encode: async (value) => new TextEncoder().encode(JSON.stringify(value)),
  });
  expect((await client.put('auto', { saveSchemaVersion: 1, data: { n: 1 }, reason: 'checkpoint' })).state).toBe(
    'queued',
  );
  expect((await client.put('auto', { saveSchemaVersion: 1, data: { n: 2 }, reason: 'checkpoint' })).state).toBe(
    'queued',
  );
  expect(await outbox.pending()).toHaveLength(2);
  online = true;
  await client.drain(true);
  expect(head).toBe(2);
  expect(await outbox.pending()).toEqual([]);
  expect(await outbox.localCopies()).toEqual([]);
  client.dispose();
  await Outbox.deleteDatabase(name);
});

it('bounds repeated offline snapshots while keeping the oldest retry and newest complete save', async () => {
  const name = `save-coalesce-${crypto.randomUUID()}`;
  const outbox = await Outbox.open(name);
  let online = false;
  let head = 0;
  const uploaded: number[] = [];
  const fetch = vi.fn(async (_path: RequestInfo | URL, init?: RequestInit) => {
    if (!online) throw new TypeError('offline');
    const headers = init?.headers as Record<string, string>;
    if (Number(headers['if-match']) !== head) return Response.json({ headRevision: head }, { status: 409 });
    const body = JSON.parse(new TextDecoder().decode(init?.body as ArrayBuffer)) as { data: { n: number } };
    uploaded.push(body.data.n);
    return Response.json({ revision: ++head });
  });
  const client = new SaveClient({
    baseUrl: '/api/v1',
    userId: 'u_one',
    gameId: 'g_one',
    deviceId: 'device_one',
    tabId: 'tab_one',
    branchId: 'b_one',
    buildId: 'build_one',
    outbox,
    fetch: fetch as typeof globalThis.fetch,
    onlineTarget: new EventTarget(),
    encode: async (value) => new TextEncoder().encode(JSON.stringify(value)),
  });
  for (let n = 1; n <= 10; n++) await client.put('auto', { saveSchemaVersion: 1, data: { n }, reason: 'interval' });
  expect(await outbox.pending()).toHaveLength(2);
  online = true;
  await client.drain(true);
  expect(uploaded).toEqual([1, 10]);
  expect(await outbox.pending()).toEqual([]);
  client.dispose();
  await Outbox.deleteDatabase(name);
});

it('restores the newest local save after reopening the account outbox', async () => {
  const name = `save-reopen-${crypto.randomUUID()}`;
  const options = {
    baseUrl: '/api/v1',
    userId: 'u_one',
    gameId: 'g_one',
    deviceId: 'device_one',
    tabId: 'tab_one',
    branchId: 'b_one',
    buildId: 'build_one',
    fetch: vi.fn(async () => {
      throw new TypeError('offline');
    }) as typeof globalThis.fetch,
    onlineTarget: new EventTarget(),
    encode: async (value: unknown) => new Uint8Array(gzipSync(JSON.stringify(value))),
  };
  const first = new SaveClient({ ...options, outbox: await Outbox.open(name) });
  await first.put('auto', { saveSchemaVersion: 1, data: { progress: 12 }, reason: 'hidden' });
  first.dispose();
  const second = new SaveClient({ ...options, outbox: await Outbox.open(name) });
  expect(await second.loadLocal('auto')).toEqual({
    state: 'queued',
    headRevision: 0,
    save: { saveSchemaVersion: 1, data: { progress: 12 } },
  });
  second.dispose();
  await Outbox.deleteDatabase(name);
});

it('exports an account-bound conflict copy and removes it only after an explicit discard', async () => {
  const name = `save-conflict-${crypto.randomUUID()}`;
  const outbox = await Outbox.open(name);
  const client = new SaveClient({
    baseUrl: '/api/v1',
    userId: 'u_one',
    gameId: 'g_one',
    deviceId: 'device_one',
    tabId: 'tab_one',
    branchId: 'b_one',
    buildId: 'build_one',
    outbox,
    fetch: vi.fn(async () => Response.json({ headRevision: 7 }, { status: 409 })) as typeof globalThis.fetch,
    onlineTarget: new EventTarget(),
    encode: async (value) => new Uint8Array(gzipSync(JSON.stringify(value))),
  });
  expect((await client.put('auto', { saveSchemaVersion: 1, data: { progress: 4 }, reason: 'manual' })).state).toBe(
    'conflict',
  );
  const copies = await client.conflictCopies('auto');
  expect(copies).toHaveLength(1);
  expect((await client.loadLocal('auto', copies[0]!.key))?.save.data).toEqual({ progress: 4 });
  await client.discardConflict(copies[0]!.key);
  expect(await client.conflictCopies('auto')).toEqual([]);
  expect(client.state('auto')).toBe('idle');
  client.dispose();
  await Outbox.deleteDatabase(name);
});
