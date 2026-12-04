import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { directoryStamps, idIndexFresh } from '../src/id-fresh.js';

it('checks large input lists in workers and catches in-place edits', async () => {
  const root = mkdtempSync(join(tmpdir(), 'asset-id-fresh-'));
  const dir = join(root, 'packs', 'one', 'cards');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'one.card.json');
  writeFileSync(path, '{}');
  const built = Date.now() + 1000;
  const state = directoryStamps(root, built);
  const inputs = Array<string>(4000).fill('packs/one/cards/one.card.json');
  expect(await idIndexFresh(root, inputs, state, built)).toBe(true);
  const changed = new Date(built + 1000);
  utimesSync(path, changed, changed);
  expect(await idIndexFresh(root, inputs, state, built)).toBe(false);
});
