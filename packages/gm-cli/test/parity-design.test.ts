import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { designUrl, designWidth, serveDesign } from '../src/look/parity-design.js';

it('serves workspace artboards and the assets mount, while blocking other symlinks', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'parity-design-'));
  const root = join(temp, 'workspace');
  const assets = join(temp, 'assets');
  mkdirSync(root);
  mkdirSync(assets);
  writeFileSync(join(root, 'board.html'), 'board');
  writeFileSync(join(assets, 'art.png'), 'art');
  writeFileSync(join(temp, 'private.txt'), 'private');
  mkdirSync(join(root, '.private'));
  writeFileSync(join(root, '.private', 'secret.txt'), 'secret');
  symlinkSync(assets, join(root, 'assets-local'));
  symlinkSync(join(temp, 'private.txt'), join(root, 'escape.txt'));
  symlinkSync(join(root, '.private', 'secret.txt'), join(root, 'secret.txt'));
  const server = await serveDesign(root);
  try {
    expect(await (await fetch(designUrl(server.url, root, join(root, 'board.html')))).text()).toBe('board');
    expect(await (await fetch(new URL('/assets-local/art.png', server.url))).text()).toBe('art');
    expect((await fetch(new URL('/escape.txt', server.url))).status).toBe(404);
    expect((await fetch(new URL('/secret.txt', server.url))).status).toBe(404);
    expect(() => designUrl(server.url, root, join(root, 'escape.txt'))).toThrow();
  } finally {
    await server.close();
    rmSync(temp, { recursive: true, force: true });
  }
});

it('reads the fixed width an artboard is drawn for, so other viewports are not-designed rather than failed', () => {
  /* Blobs' portrait select artboard: a landscape capture of it can never match. */
  expect(designWidth('<meta charset="utf-8">\n<meta name="viewport" content="width=390, initial-scale=1">')).toBe(390);
  expect(designWidth(`<meta content='width=844' name=viewport>`)).toBe(844);
  /* Responsive sources define every viewport. */
  expect(designWidth('<meta name="viewport" content="width=device-width, initial-scale=1">')).toBeNull();
  expect(designWidth('<style>body{min-width:390px}</style><div data-part="board"></div>')).toBeNull();
});
