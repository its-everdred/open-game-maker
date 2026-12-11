import { afterEach, expect, it, vi } from 'vitest';
import { verifyPrivateTile } from '../src/catalog/verify-private-tile.js';

afterEach(() => vi.unstubAllGlobals());

it('requires a successful confirmation from the commit service', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ blocked: true }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetcher);
  const digest = 'a'.repeat(64);
  expect(await verifyPrivateTile('http://127.0.0.1:4301', 'test-token', digest)).toBe(true);
  expect(fetcher).toHaveBeenCalledWith(
    new URL(`/internal/catalogue/blocked/${digest}`, 'http://127.0.0.1:4301'),
    expect.objectContaining({ headers: { authorization: 'Bearer test-token' }, signal: expect.any(AbortSignal) }),
  );
  expect(await verifyPrivateTile('http://127.0.0.1:4301', 'test-token', digest)).toBe(false);
});
