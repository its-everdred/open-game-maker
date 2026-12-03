import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

import { sharedCardIndex } from '../src/catalog/card-index-cache.js';

it('shares concurrent and unchanged loads, and reloads a changed card', async () => {
  const root = mkdtempSync(join(tmpdir(), 'shared-card-index-'));
  try {
    cpSync(fileURLToPath(new URL('../../../packages/asset-cards/test/fixtures/library', import.meta.url)), root, {
      recursive: true,
    });
    mkdirSync(join(root, 'index'));
    const [first, concurrent] = await Promise.all([sharedCardIndex(root), sharedCardIndex(root)]);
    expect(concurrent).toBe(first);
    // The first call builds the missing disk index and must not parse it again.
    const stable = await sharedCardIndex(root);
    expect(stable).toBe(first);
    expect(await sharedCardIndex(root)).toBe(stable);
    const path = join(root, 'packs/kenney-mini-dungeon/cards/character-orc.card.json');
    const card = JSON.parse(readFileSync(path, 'utf8'));
    card.title = 'Changed Orc';
    writeFileSync(path, JSON.stringify(card));
    const future = new Date(Date.now() + 60_000);
    utimesSync(path, future, future);
    const changed = await sharedCardIndex(root);
    expect(changed).not.toBe(stable);
    expect(changed.cards.find((entry) => entry.id === card.id)?.title).toBe('Changed Orc');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
