// Funnel must use this listener, never the private API port. Do not use forwarded headers to
// distinguish traffic: the reverse proxy and local callers both connect from loopback.
export function publicFetch(fetch: (request: Request) => Response | Promise<Response>) {
  return (request: Request): Response | Promise<Response> => {
    let path = new URL(request.url).pathname;
    try {
      // Treat encoded and double-encoded separators as separators before checking the first segment.
      for (let i = 0; i < 4 && /%[0-9a-f]{2}/iu.test(path); i++) path = decodeURIComponent(path);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (/%[0-9a-f]{2}/iu.test(path)) return new Response(null, { status: 400 });
    const segments: string[] = [];
    for (const part of path.replaceAll('\\', '/').split('/')) {
      if (part === '..') segments.pop();
      else if (part && part !== '.') segments.push(part);
    }
    if (segments[0]?.toLowerCase() === 'internal') return new Response(null, { status: 404 });
    return fetch(request);
  };
}
