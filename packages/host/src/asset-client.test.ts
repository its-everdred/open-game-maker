import { MessageChannel } from 'node:worker_threads';
import { afterEach, expect, it, vi } from 'vitest';
import { createAssetClient } from './asset-client.js';
import { serveAssetPort } from './asset-broker.js';

afterEach(() => vi.unstubAllGlobals());

it('requests bytes over a port without putting credentials in the frame URL', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('asset'));
  vi.stubGlobal('fetch', fetch);
  const channel = new MessageChannel();
  const stop = serveAssetPort(channel.port1 as unknown as MessagePort, 'game', 'build');
  const client = createAssetClient(channel.port2 as unknown as MessagePort);
  try {
    expect(new TextDecoder().decode(await client.read('assets/item.bin'))).toBe('asset');
    expect(fetch.mock.calls[0]![0]).toBe('/api/v1/artifacts/bytes/game/build/assets/item.bin');
    await expect(client.read('../other/file')).rejects.toThrow('Asset unavailable');
  } finally {
    client.close();
    stop();
  }
});

it('rejects outstanding requests when the channel closes', async () => {
  const channel = new MessageChannel();
  const client = createAssetClient(channel.port1 as unknown as MessagePort);
  const pending = client.read('asset.bin');
  client.close();
  await expect(pending).rejects.toThrow('Asset channel closed');
  await expect(client.read('asset.bin')).rejects.toThrow('Asset channel closed');
  channel.port2.close();
});

it('queues a large preload burst and delivers all responses', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('x')),
  );
  const channel = new MessageChannel();
  const stop = serveAssetPort(channel.port1 as unknown as MessagePort, 'game', 'build');
  const client = createAssetClient(channel.port2 as unknown as MessagePort);
  try {
    const results = await Promise.all(Array.from({ length: 329 }, (_, index) => client.read(`assets/${index}.bin`)));
    expect(results).toHaveLength(329);
    expect(results.every((result) => result.byteLength === 1)).toBe(true);
  } finally {
    client.close();
    stop();
  }
});

it('rejects outstanding reads when the broker closes its port', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise<Response>(() => undefined)),
  );
  const channel = new MessageChannel();
  const stop = serveAssetPort(channel.port1 as unknown as MessagePort, 'game', 'build');
  const client = createAssetClient(channel.port2 as unknown as MessagePort);
  const pending = client.read('asset.bin');
  stop();
  await expect(pending).rejects.toThrow('Asset channel closed');
  client.close();
});

it('times out a lost response even while another request completes', async () => {
  vi.useFakeTimers();
  try {
    const port = {
      onmessage: null as ((event: MessageEvent<unknown>) => void) | null,
      postMessage: vi.fn(),
      start: vi.fn(),
      close: vi.fn(),
    };
    const client = createAssetClient(port as unknown as MessagePort);
    const lost = client.read('lost.bin');
    const rejection = expect(lost).rejects.toThrow('Asset channel closed');
    port.onmessage?.({ data: { type: 'started', id: '0' } } as MessageEvent);
    await vi.advanceTimersByTimeAsync(59_000);
    const later = client.read('later.bin');
    port.onmessage?.({ data: { id: '1', status: 200, nonce: 'receipt', body: new ArrayBuffer(1) } } as MessageEvent);
    expect((await later).byteLength).toBe(1);
    await vi.advanceTimersByTimeAsync(1_001);
    await rejection;
  } finally {
    vi.useRealTimers();
  }
});

it('keeps queued requests alive while a slow active request makes progress', async () => {
  vi.useFakeTimers();
  try {
    const port = {
      onmessage: null as ((event: MessageEvent<unknown>) => void) | null,
      postMessage: vi.fn(),
      start: vi.fn(),
      close: vi.fn(),
    };
    const client = createAssetClient(port as unknown as MessagePort);
    const first = client.read('first.bin');
    const second = client.read('second.bin');
    port.onmessage?.({ data: { type: 'started', id: '0' } } as MessageEvent);
    for (let index = 0; index < 20; index += 1) {
      await vi.advanceTimersByTimeAsync(20_000);
      port.onmessage?.({ data: { type: 'progress', id: '0' } } as MessageEvent);
    }
    port.onmessage?.({ data: { id: '0', status: 200, nonce: 'one', body: new ArrayBuffer(1) } } as MessageEvent);
    port.onmessage?.({ data: { type: 'started', id: '1' } } as MessageEvent);
    port.onmessage?.({ data: { id: '1', status: 200, nonce: 'two', body: new ArrayBuffer(1) } } as MessageEvent);
    expect((await Promise.all([first, second])).map((value) => value.byteLength)).toEqual([1, 1]);
    client.close();
  } finally {
    vi.useRealTimers();
  }
});

it('retries a larger asset with a larger admission limit', async () => {
  const port = {
    onmessage: null as ((event: MessageEvent<unknown>) => void) | null,
    postMessage: vi.fn(),
    start: vi.fn(),
    close: vi.fn(),
  };
  const client = createAssetClient(port as unknown as MessagePort);
  const pending = client.read('large.bin');
  port.onmessage?.({ data: { id: '0', status: 413 } } as MessageEvent);
  expect(port.postMessage.mock.calls[1]![0]).toMatchObject({ id: '0', limit: 128 * 1024 * 1024 });
  port.onmessage?.({ data: { id: '0', status: 200, nonce: 'receipt', body: new ArrayBuffer(1) } } as MessageEvent);
  expect((await pending).byteLength).toBe(1);
  client.close();
});

it('starts four small assets concurrently under the default limits', async () => {
  const fetch = vi.fn(() => new Promise<Response>(() => undefined));
  vi.stubGlobal('fetch', fetch);
  const channel = new MessageChannel();
  const stop = serveAssetPort(channel.port1 as unknown as MessagePort, 'game', 'build');
  const client = createAssetClient(channel.port2 as unknown as MessagePort);
  const requests = Array.from({ length: 8 }, (_, index) => client.read(`${index}.bin`).catch(() => undefined));
  try {
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(4));
  } finally {
    client.close();
    stop();
    await Promise.all(requests);
  }
});

it('enforces a caller-supplied streaming size limit without retrying larger', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('123456')),
  );
  const channel = new MessageChannel();
  const stop = serveAssetPort(channel.port1 as unknown as MessagePort, 'game', 'build');
  const client = createAssetClient(channel.port2 as unknown as MessagePort);
  try {
    await expect(client.read('module.js', 4)).rejects.toThrow('Asset unavailable');
  } finally {
    client.close();
    stop();
  }
});
