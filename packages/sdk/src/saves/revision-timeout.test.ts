import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';

import { SaveClient } from './client.js';
import { Outbox } from './outbox.js';

it.each(['request', 'body'] as const)('bounds a stalled retained-revision %s', async (stall) => {
  const name = `save-revision-deadline-${crypto.randomUUID()}`;
  const outbox = await Outbox.open(name);
  vi.useFakeTimers();
  try {
    const client = new SaveClient({
      baseUrl: '/api/v1',
      userId: 'u_one',
      gameId: 'g_one',
      deviceId: 'device_one',
      tabId: 'tab_one',
      branchId: 'main',
      buildId: 'build_one',
      outbox,
      onlineTarget: new EventTarget(),
      requestTimeoutMs: 20,
      fetch: async () =>
        stall === 'request'
          ? new Promise<Response>(() => undefined)
          : new Response(new ReadableStream({ start: () => undefined })),
    });
    const outcome = client.loadRevision('auto', 1).then(
      () => 'resolved',
      (error: Error) => error.message,
    );
    await vi.advanceTimersByTimeAsync(30);
    expect(await Promise.race([outcome, Promise.resolve('pending')])).toBe('save request timed out');
    client.dispose();
  } finally {
    vi.useRealTimers();
    outbox.close();
    await Outbox.deleteDatabase(name);
  }
});
