import { describe, expect, it, vi } from 'vitest';
import { serve } from '@hono/node-server';
import type { AddressInfo } from 'node:net';

import { publicFetch } from '../src/app/public-fetch.js';

describe('public API listener', () => {
  it('never forwards internal paths, including encoded variants, even with internal credentials', async () => {
    const upstream = vi.fn(() => new Response('private', { status: 200 }));
    const fetch = publicFetch(upstream);
    for (const path of [
      '/internal',
      '/internal/voice/instruct',
      '/%69nternal/voice',
      '/%2569nternal/voice',
      '//internal/voice',
      '/internal%2fvoice',
    ]) {
      const response = await fetch(new Request(`http://localhost${path}`, { headers: { 'x-ogm-internal': 'secret' } }));
      expect(response.status, path).toBe(404);
    }
    expect(upstream).not.toHaveBeenCalled();
    expect((await fetch(new Request('http://localhost/api/v1/games'))).status).toBe(200);
    expect(upstream).toHaveBeenCalledOnce();
    expect((await fetch(new Request('http://localhost/api/v1/games/100%25'))).status).toBe(200);
  });

  it('exposes the public listener while preserving private loopback routes', async () => {
    const app = (request: Request) => new Response(new URL(request.url).pathname);
    const privateServer = serve({ fetch: app, hostname: '127.0.0.1', port: 0 });
    const publicServer = serve({ fetch: publicFetch(app), hostname: '127.0.0.1', port: 0 });
    try {
      await Promise.all([
        new Promise<void>((resolve) => privateServer.once('listening', resolve)),
        new Promise<void>((resolve) => publicServer.once('listening', resolve)),
      ]);
      const privateOrigin = `http://127.0.0.1:${(privateServer.address() as AddressInfo).port}`;
      const publicOrigin = `http://127.0.0.1:${(publicServer.address() as AddressInfo).port}`;
      const headers = { 'x-ogm-internal': 'secret' };
      expect((await fetch(`${privateOrigin}/internal/test`, { headers })).status).toBe(200);
      expect((await fetch(`${publicOrigin}/internal/test`, { headers })).status).toBe(404);
      expect((await fetch(`${publicOrigin}/api/v1/games`)).status).toBe(200);
    } finally {
      privateServer.close();
      publicServer.close();
    }
  });
});
