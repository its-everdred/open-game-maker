import { afterEach, expect, it, vi } from 'vitest';
import { serve } from '@hono/node-server';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { verifyPrivateTile } from '../src/catalog/verify-private-tile.js';
import { blockPrivateTile, initializePrivateTileRegistry } from '../src/catalog/private-tile-blocklist.js';
import { createBlocklistLoader } from '../../commit/src/boundary/blocklist.js';
import { createCommitApp } from '../../commit/src/server.js';
import { contextWith, fakeRequest } from '../../commit/test/helpers.js';

afterEach(() => vi.unstubAllGlobals());

it('batches confirmations and fails closed when the commit service is unavailable', async () => {
  const digest = 'a'.repeat(64);
  const other = 'b'.repeat(64);
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ blocked: [digest] }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetcher);
  expect(
    await Promise.all([
      verifyPrivateTile('http://127.0.0.1:4301', 'test-token', digest),
      verifyPrivateTile('http://127.0.0.1:4301', 'test-token', other),
    ]),
  ).toEqual([true, false]);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledWith(
    new URL('/internal/catalogue/blocked', 'http://127.0.0.1:4301'),
    expect.objectContaining({
      method: 'POST',
      headers: { authorization: 'Bearer test-token', 'content-type': 'application/json' },
      body: JSON.stringify({ digests: [digest, other] }),
      signal: expect.any(AbortSignal),
    }),
  );
  expect(await verifyPrivateTile('http://127.0.0.1:4301', 'test-token', digest)).toBe(false);
});

it('confirms an initialized registry through the actual loopback commit endpoint', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ogm-tile-confirm-'));
  const path = join(root, 'blocklist.txt');
  const token = 't'.repeat(32);
  const digest = 'c'.repeat(64);
  await writeFile(path, '');
  await initializePrivateTileRegistry(path);
  await blockPrivateTile(path, digest);
  const { request } = fakeRequest(() => ({}));
  const { repos, ...operations } = contextWith(request);
  const app = createCommitApp({
    serviceToken: token,
    repos,
    operations,
    audit: { async append() {} },
    blocklist: createBlocklistLoader(path, undefined, { requireRegistry: true }),
    remoteAddress: () => '127.0.0.1',
  });
  const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 });
  try {
    if (!server.listening) await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('missing loopback listener');
    expect(await verifyPrivateTile(`http://127.0.0.1:${address.port}`, token, digest)).toBe(true);
    expect(await verifyPrivateTile(`http://127.0.0.1:${address.port}`, token, 'd'.repeat(64))).toBe(false);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    await rm(root, { recursive: true, force: true });
  }
});
