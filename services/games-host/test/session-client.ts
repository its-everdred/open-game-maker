import type { Hono } from 'hono';

/** Existing content tests exercise the authenticated path; anonymous access has its own tests. */
export function withSession(app: Hono) {
  return {
    get: app.get.bind(app),
    request(input: RequestInfo | URL, init: RequestInit = {}) {
      const headers = new Headers(init.headers);
      if (!headers.has('cookie')) headers.set('cookie', 'session=test');
      return app.request(input, { ...init, headers });
    },
  };
}
