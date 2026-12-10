import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

import { indexStamp, isSharedCardIndexCurrent, sharedCardIndex } from '../src/catalog/card-index-cache.js';

it('shares concurrent and unchanged loads, and reloads a changed card', async () => {
  const root = mkdtempSync(join(tmpdir(), 'shared-card-index-'));
  try {
    cpSync(fileURLToPath(new URL('../../../packages/asset-cards/test/fixtures/library', import.meta.url)), root, {
      recursive: true,
    });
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
    const index = join(root, 'index', 'cards.index.json');
    const stamp = indexStamp(statSync(index));
    expect(await isSharedCardIndexCurrent(root, changed, stamp)).toBe(true);
    const replacement = join(root, 'index', 'replacement.json');
    writeFileSync(replacement, readFileSync(index));
    renameSync(replacement, index);
    expect(await isSharedCardIndexCurrent(root, changed, stamp)).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
