import { Hono } from 'hono';
import { afterEach, expect, it, vi } from 'vitest';
import { mediaProxy } from '../src/artifacts/media-proxy.js';
import type { ApiBindings } from '../src/app/types.js';
import { authorizedGrant } from '../src/artifacts/authorized-grant.js';
import sharp from 'sharp';

vi.mock('../src/artifacts/authorized-grant.js', () => ({ authorizedGrant: vi.fn() }));

const app = new Hono<ApiBindings>();
app.use('*', async (c, next) => {
  c.set('deps', { config: { gamesOrigin: 'https://games.example.test' } } as ApiBindings['Variables']['deps']);
  await next();
});
app.on(['GET', 'HEAD'], '/api/v1/artifacts/media/*', mediaProxy);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('streams game media through the configured host with its grant and range intact', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response('part', { status: 206, headers: { 'content-range': 'bytes 0-3/8' } }));
  vi.stubGlobal('fetch', fetch);
  vi.mocked(authorizedGrant).mockResolvedValue('a'.repeat(43));
  const path = '/d/game/build/media/trailer.mp4';
  const response = await app.request(`/api/v1/artifacts/media${path}`, { headers: { range: 'bytes=0-3' } });
  expect(response.status).toBe(206);
  expect(await response.text()).toBe('part');
  expect(response.headers.get('content-range')).toBe('bytes 0-3/8');
  expect(response.headers.get('content-security-policy')).toContain('sandbox');
  expect(fetch.mock.calls[0]![0].href).toBe(
    `https://games.example.test/d/game/build/${'a'.repeat(43)}/media/trailer.mp4`,
  );
  expect(fetch.mock.calls[0]![1].headers.get('range')).toBe('bytes=0-3');
});

it('rejects executable paths and upstream redirects', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response(null, { status: 302, headers: { location: 'https://elsewhere.test' } }));
  vi.stubGlobal('fetch', fetch);
  vi.mocked(authorizedGrant).mockResolvedValue('a'.repeat(43));
  expect((await app.request('/api/v1/artifacts/media/d/game/build/game.js')).status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
  expect((await app.request('/api/v1/artifacts/media/d/game/build/media/cover.png')).status).toBe(404);
  expect(fetch.mock.calls[0]![1].redirect).toBe('manual');
});

it('does not turn an upstream grant denial into media access', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('not found', { status: 404 })));
  vi.mocked(authorizedGrant).mockResolvedValue('b'.repeat(43));
  const path = '/d/game/build/media/cover.png';
  const response = await app.request(`/api/v1/artifacts/media${path}`);
  expect(response.status).toBe(404);
});

it('preserves an upstream temporary authorization failure without exposing its body', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private upstream details', { status: 503 })));
  vi.mocked(authorizedGrant).mockResolvedValue('b'.repeat(43));
  const response = await app.request('/api/v1/artifacts/media/d/game/build/media/cover.png');
  expect(response.status).toBe(503);
  expect(response.headers.get('retry-after')).toBe('1');
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('access-control-allow-origin')).toBe('*');
  expect(response.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
  expect(await response.text()).not.toContain('private upstream details');
});

it('does not fetch media after session access is revoked', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  vi.mocked(authorizedGrant).mockResolvedValue(null);
  expect((await app.request('/api/v1/artifacts/media/d/game/build/media/cover.png')).status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});

it('bounds a legacy loading PNG without caching or forwarding a range', async () => {
  const original = await sharp({ create: { width: 1440, height: 2560, channels: 3, background: '#346789' } })
    .png()
    .toBuffer();
  const fetch = vi.fn().mockResolvedValue(new Response(new Uint8Array(original), { status: 200 }));
  vi.stubGlobal('fetch', fetch);
  vi.mocked(authorizedGrant).mockResolvedValue('a'.repeat(43));
  const response = await app.request('/api/v1/artifacts/media/d/game/build/media/loading.png?loadingPreview=1', {
    headers: { range: 'bytes=0-100' },
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('image/png');
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(fetch.mock.calls[0]![1].headers.has('range')).toBe(false);
  const output = Buffer.from(await response.arrayBuffer());
  expect(output.length).toBeLessThanOrEqual(1_500_000);
  const metadata = await sharp(output).metadata();
  expect(Math.max(metadata.width!, metadata.height!)).toBeLessThanOrEqual(960);
});

it('queues simultaneous legacy loading-art conversions instead of dropping one', async () => {
  const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#123456' } })
    .png()
    .toBuffer();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(new Uint8Array(png))),
  );
  vi.mocked(authorizedGrant).mockResolvedValue('a'.repeat(43));
  const responses = await Promise.all(
    [1, 2, 3].map(() => app.request('/api/v1/artifacts/media/d/game/build/media/loading.png?loadingPreview=1')),
  );
  expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
});
