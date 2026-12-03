import { Hono } from 'hono';
import { afterEach, expect, it, vi } from 'vitest';
import { mediaProxy } from '../src/artifacts/media-proxy.js';
import type { ApiBindings } from '../src/app/types.js';
import { authorizedGrant } from '../src/artifacts/authorized-grant.js';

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
  const response = await app.request(`/api/v1/artifacts/media${path}`, {
    headers: { range: 'bytes=0-3', cookie: 'session=example' },
  });
  expect(response.status).toBe(206);
  expect(await response.text()).toBe('part');
  expect(response.headers.get('content-range')).toBe('bytes 0-3/8');
  expect(response.headers.get('content-security-policy')).toContain('sandbox');
  expect(fetch.mock.calls[0]![0].href).toBe(
    `https://games.example.test/d/game/build/${'a'.repeat(43)}/media/trailer.mp4`,
  );
  expect(fetch.mock.calls[0]![1].headers.get('range')).toBe('bytes=0-3');
  expect(fetch.mock.calls[0]![1].headers.get('cookie')).toBe('session=example');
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
