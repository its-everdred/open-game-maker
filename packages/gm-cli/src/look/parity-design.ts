import { createReadStream, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, relative, sep } from 'node:path';
import { pipeline } from 'node:stream';
import type { Rect } from './score.js';

const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

/** Serve the workspace and its explicit assets-local mount without exposing other symlink targets. */
export async function serveDesign(root: string): Promise<{ url: string; close(): Promise<void> }> {
  const workspace = realpathSync(root);
  let assets: string | undefined;
  try {
    assets = realpathSync(join(workspace, 'assets-local'));
  } catch {
    /* Optional asset library. */
  }
  const server = createServer((request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      if (path.split('/').some((segment) => segment.startsWith('.'))) throw new Error('hidden path');
      const isAsset = path === '/assets-local' || path.startsWith('/assets-local/');
      const base = isAsset ? assets : workspace;
      if (!base) throw new Error('asset library unavailable');
      const name = isAsset ? path.slice('/assets-local'.length) : path;
      let file = realpathSync(join(base, name));
      if (file !== base && !file.startsWith(base + sep)) throw new Error('outside root');
      if (statSync(file).isDirectory()) file = realpathSync(join(file, 'index.html'));
      if (file !== base && !file.startsWith(base + sep)) throw new Error('outside root');
      response.writeHead(200, { 'content-type': types[extname(file).toLowerCase()] ?? 'application/octet-stream' });
      pipeline(createReadStream(file), response, () => {});
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

/** Return a server URL only for a design source within the workspace. */
export function designUrl(server: string, root: string, source: string): string {
  const rel = relative(realpathSync(root), realpathSync(source));
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`)) throw new Error('design source must be inside workspace');
  return new URL(rel.split(sep).map(encodeURIComponent).join('/'), server).href;
}

/** Artboard annotations are unique, visible CSS-pixel boxes. */
export function designParts(): Record<string, Rect> {
  const parts: Record<string, Rect> = Object.create(null) as Record<string, Rect>;
  for (const element of document.querySelectorAll('[data-part]')) {
    const name = element.getAttribute('data-part')?.trim();
    if (!name || Object.hasOwn(parts, name)) throw new Error(`empty or duplicate data-part: ${name ?? ''}`);
    const box = element.getBoundingClientRect();
    parts[name] = { x: box.x, y: box.y, w: box.width, h: box.height };
  }
  return parts;
}

/** Render the artboard at a fixed CSS-pixel viewport with WebKit. */
export async function captureDesign(
  browser: Awaited<ReturnType<typeof import('@ogm/gm-verify').launchWebkit>>,
  url: string,
  width: number,
  height: number,
): Promise<{ image: Buffer; parts: Record<string, Rect> }> {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    const response = await page.goto(url, { waitUntil: 'networkidle', timeout: 30_000 });
    if (!response?.ok()) throw new Error(`design navigation failed (${response?.status() ?? 'no response'})`);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const parts = await page.evaluate(designParts);
    return { image: await page.screenshot(), parts };
  } finally {
    await context.close();
  }
}
