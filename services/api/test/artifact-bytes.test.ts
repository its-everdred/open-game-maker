import { Hono } from 'hono';
import { afterEach, expect, it, vi } from 'vitest';
import type { ApiBindings } from '../src/app/types.js';
import { authorizedGrant } from '../src/artifacts/authorized-grant.js';
import { artifactBytes } from '../src/artifacts/artifact-bytes.js';

vi.mock('../src/artifacts/authorized-grant.js', () => ({ authorizedGrant: vi.fn() }));
const app = new Hono<ApiBindings>();
app.use('*', async (c, next) => {
  c.set('deps', { config: { gamesOrigin: 'https://games.example.test' } } as ApiBindings['Variables']['deps']);
  await next();
});
app.on(['GET', 'HEAD'], '/api/v1/artifacts/bytes/*', artifactBytes);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('fetches bytes through the games host with the grant in a header', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('code', { headers: { 'content-type': 'text/javascript' } }));
  vi.stubGlobal('fetch', fetch);
  vi.mocked(authorizedGrant).mockResolvedValue('a'.repeat(43));
  const response = await app.request('/api/v1/artifacts/bytes/game/build/assets/main.js', {
    headers: { 'sec-fetch-site': 'same-origin', 'x-ogm-artifact-request': '1' },
  });
  expect(response.status).toBe(200);
  expect(await response.text()).toBe('code');
  expect(response.headers.get('content-type')).toBe('application/octet-stream');
  expect(response.headers.get('content-disposition')).toBe('attachment');
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(fetch.mock.calls[0]![0].href).toBe('https://games.example.test/h/game/build/assets/main.js');
  expect(fetch.mock.calls[0]![1].headers.get('x-ogm-artifact-grant')).toBe('a'.repeat(43));
});

it('denies cross-site callers and revoked sessions without fetching', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  vi.mocked(authorizedGrant).mockResolvedValue(null);
  expect(
    (
      await app.request('/api/v1/artifacts/bytes/game/build/file.js', {
        headers: { 'sec-fetch-site': 'cross-site', 'x-ogm-artifact-request': '1' },
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await app.request('/api/v1/artifacts/bytes/game/build/file.js', {
        headers: { 'sec-fetch-site': 'same-origin', 'x-ogm-artifact-request': '1' },
      })
    ).status,
  ).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});
