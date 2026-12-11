import { afterEach, expect, it, vi } from 'vitest';
import { verifyPrivateTile } from '../src/catalog/verify-private-tile.js';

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
