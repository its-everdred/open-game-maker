import type { Context } from 'hono';
import type { ApiBindings } from '../app/types.js';
import { authorizedGrant } from './authorized-grant.js';

// The response is always an attachment: untrusted game HTML and scripts must never execute on the app origin.
export async function artifactBytes(c: Context<ApiBindings>): Promise<Response> {
  if (c.req.header('sec-fetch-site') !== 'same-origin' || c.req.header('x-ogm-artifact-request') !== '1')
    return c.notFound();
  const path = new URL(c.req.url).pathname.slice('/api/v1/artifacts/bytes/'.length);
  const match = /^([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_./~-]+)$/u.exec(path);
  if (!match || match[3]!.split('/').some((part) => !part || part === '.' || part === '..')) return c.notFound();
  const [, gameId, buildId, file] = match;
  const token = await authorizedGrant(c.get('deps'), c.get('principal'), gameId!, buildId!, c.req.raw.headers);
  if (!token) return c.notFound();
  const target = new URL(`/h/${gameId}/${buildId}/${file}`, c.get('deps').config.gamesOrigin);
  const headers = new Headers({ 'x-ogm-artifact-grant': token });
  const range = c.req.header('range');
  if (range) headers.set('range', range);
  let response: Response;
  try {
    response = await fetch(target, {
      method: c.req.method,
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return c.text('Asset unavailable', 502, { 'Cache-Control': 'no-store' });
  }
  if (![200, 206, 416].includes(response.status)) {
    await response.body?.cancel();
    return response.status === 503
      ? c.text('Asset unavailable', 503, { 'Cache-Control': 'no-store', 'Retry-After': '1' })
      : c.notFound();
  }
  const output = new Headers({
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': 'attachment',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  for (const name of ['content-range', 'accept-ranges']) {
    const value = response.headers.get(name);
    if (value) output.set(name, value);
  }
  return new Response(response.body, { status: response.status, headers: output });
}
