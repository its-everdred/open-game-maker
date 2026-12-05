import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { designUrl, serveDesign } from '../src/look/parity-design.js';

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
