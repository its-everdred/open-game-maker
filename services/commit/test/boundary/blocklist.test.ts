import { appendFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { createBlocklistLoader, parseBlocklist } from '../../src/boundary/blocklist.js';

describe('blocklist loader', () => {
  it('parses the sha256 column and ignores comments and malformed rows', () => {
    const first = 'a'.repeat(64);
    const second = 'b'.repeat(64);
    expect(parseBlocklist(`# generated\n${first}  12  a.bin\nnot-a-hash  4  no\n${second}  9  b.bin\n`)).toEqual(
      new Set([first, second]),
    );
  });

  it('reloads when the file changes and warns once while unavailable', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'ogm-boundary-'));
    const path = join(directory, 'blocklist.txt');
    const warn = vi.fn();
    const loader = createBlocklistLoader(path, warn);

    await expect(loader.load()).resolves.toBeNull();
    await expect(loader.load()).resolves.toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);

    const first = 'a'.repeat(64);
    await writeFile(path, `${first}  1  a\n`);
    await expect(loader.load()).resolves.toEqual(new Set([first]));

    const second = 'b'.repeat(64);
    await writeFile(path, `${second}  1  b\n`);
    await expect(loader.load()).resolves.toEqual(new Set([second]));
  });

  it('adds registered private thumbnail hashes and fails closed if their registry disappears', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'ogm-private-tiles-'));
    try {
      const path = join(directory, 'blocklist.txt');
      const markers = `${path}.catalogue.d`;
      await writeFile(path, '');
      const loader = createBlocklistLoader(path, undefined, { requireRegistry: true });
      expect(await loader.load()).toBeNull();
      await writeFile(`${path}.catalogue.required`, '');
      await mkdir(markers);
      const first = 'a'.repeat(64);
      await writeFile(`${path}.catalogue.log`, `${first}\n`);
      await writeFile(join(markers, first), '');
      expect(await loader.load()).toEqual(new Set([first]));
      expect(await createBlocklistLoader(path).registered?.()).toBeNull();
      const second = 'b'.repeat(64);
      await appendFile(`${path}.catalogue.log`, `${second}\n`);
      await writeFile(join(markers, second), '');
      expect(await loader.load()).toEqual(new Set([first, second]));
      await writeFile(`${path}.catalogue.log`, '');
      expect(await loader.load()).toEqual(new Set([first, second]));
      expect(await createBlocklistLoader(path, undefined, { requireRegistry: true }).load()).toEqual(
        new Set([first, second]),
      );
      await appendFile(`${path}.catalogue.log`, 'partial');
      const third = 'c'.repeat(64);
      await writeFile(join(markers, third), '');
      expect((await loader.load())?.has(third)).toBe(true);
      await rm(markers, { recursive: true });
      expect(await loader.load()).toBeNull();
      await rm(`${path}.catalogue.required`);
      expect(await createBlocklistLoader(path, undefined, { requireRegistry: true }).load()).toBeNull();
      await rm(`${path}.catalogue.log`);
      expect(await createBlocklistLoader(path, undefined, { requireRegistry: true }).load()).toBeNull();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
