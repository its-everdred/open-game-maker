import { describe, expect, it, vi } from 'vitest';
import { checkAuthorizationApi } from '../src/authorization-check.js';

describe('authorization API response', () => {
  it('distinguishes explicit refusal from unavailable or malformed responses', async () => {
    const fetcher = vi.fn<typeof fetch>();
    fetcher.mockResolvedValueOnce(Response.json({ allowed: true }));
    await expect(checkAuthorizationApi('http://127.0.0.1:10000', {}, fetcher)).resolves.toEqual({ allowed: true });
    fetcher.mockResolvedValueOnce(Response.json({ allowed: false }));
    await expect(checkAuthorizationApi('http://127.0.0.1:10000', {}, fetcher)).resolves.toEqual({ allowed: false });
    fetcher.mockResolvedValueOnce(new Response('unavailable', { status: 503 }));
    await expect(checkAuthorizationApi('http://127.0.0.1:10000', {}, fetcher)).rejects.toThrow('unavailable');
    fetcher.mockResolvedValueOnce(Response.json({}));
    await expect(checkAuthorizationApi('http://127.0.0.1:10000', {}, fetcher)).rejects.toThrow('invalid');
  });
  it('forwards the requesting browser session to the authorization service', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ allowed: true }));
    await checkAuthorizationApi('http://127.0.0.1:10000', { gameId: 'game' }, fetcher, 'session=example');
    expect(fetcher).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        headers: { 'content-type': 'application/json', cookie: 'session=example' },
      }),
    );
  });
});
