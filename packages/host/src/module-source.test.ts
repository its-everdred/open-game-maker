import { createHash, webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { createModuleHooks } from './module-source.js';

const root = 'https://games.example.test/r/game/build/';
const bytes = (value: string) => new TextEncoder().encode(value).buffer;
afterEach(() => vi.unstubAllGlobals());

it('uses the shim resolver and reads only the selected build', async () => {
  const read = vi.fn(async () => bytes('export const value = 1;'));
  const hooks = createModuleHooks(root, { read });
  const resolve = vi.fn(() => `${root}assets/module.js?rev=1#fragment`);
  expect(hooks.resolve('bare-name', `${root}entry.js`, resolve)).toBe(`${root}assets/module.js?rev=1#fragment`);
  expect(await hooks.source(`${root}assets/module.js?rev=1#fragment`, {})).toEqual({
    url: `${root}assets/module.js?rev=1#fragment`,
    type: 'js',
    source: 'export const value = 1;',
  });
  expect(read).toHaveBeenCalledWith('assets/module.js', 16 * 1024 * 1024);
  expect(() => hooks.resolve('other', root, () => 'https://evil.test/a.js')).toThrow('outside selected build');
  await expect(hooks.source(`${root}assets/a%2Fb.js`, {})).rejects.toThrow('invalid module path');
});

it('preserves JSON and CSS module types and verifies integrity', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const source = '{"ok":true}';
  const hooks = createModuleHooks(root, { read: async () => bytes(source) });
  const integrity = `sha256-${createHash('sha256').update(source).digest('base64')}`;
  expect((await hooks.source(`${root}data.json`, { integrity })).type).toBe('json');
  expect((await hooks.source(`${root}style.css`, {})).type).toBe('css');
  await expect(
    hooks.source(`${root}data.json`, { integrity: 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=' }),
  ).rejects.toThrow('integrity mismatch');
});
