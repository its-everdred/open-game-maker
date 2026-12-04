import { join } from 'node:path';
import { copyFileSync, mkdirSync, readFileSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { buildIndex, loadIdIndex, writeIndex } from '../src/index.js';
import { writeIdIndex } from '../src/id-index.js';
import { libraryCopy } from './helpers.js';

const ORC = 't1:kenney-mini-dungeon/character-orc@2.0';

describe('ID index', () => {
  it('reads only requested cards while preserving collection metadata', async () => {
    const root = libraryCopy();
    const full = await buildIndex(root);
    await writeIndex(root, full);
    const result = await loadIdIndex(root, [ORC, 'unknown']);
    expect(result.cards).toEqual(full.cards.filter((card) => card.id === ORC));
    expect(result.collections).toEqual(full.collections);
  });

  it('falls back when a card changes or the sidecar is absent', async () => {
    const root = libraryCopy();
    await writeIndex(root, await buildIndex(root));
    const path = join(root, 'packs/kenney-mini-dungeon/cards/character-orc.card.json');
    const future = new Date(Date.now() + 5000);
    utimesSync(path, future, future);
    expect((await loadIdIndex(root, [ORC])).cards.length).toBeGreaterThan(1);
    unlinkSync(join(root, 'index/cards.ids.sqlite'));
    expect((await loadIdIndex(root, [ORC])).cards.length).toBeGreaterThan(1);
  });

  it('invalidates on a newly added card', async () => {
    const root = libraryCopy();
    const source = join(root, 'packs/kenney-mini-dungeon/cards/character-orc.card.json');
    const empty = join(root, 'packs/kenney-mini-dungeon/cards/empty');
    const nested = join(empty, 'nested');
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(empty, '.indexignore'), '');
    await writeIndex(root, await buildIndex(root));
    copyFileSync(source, join(nested, 'new-card.card.json'));
    expect((await loadIdIndex(root, [ORC])).cards.length).toBeGreaterThan(1);
  });

  it('keeps the last indexed card when an id occurs twice, matching CLI lookup', async () => {
    const root = libraryCopy();
    const cards = join(root, 'packs/kenney-mini-dungeon/cards');
    const duplicate = JSON.parse(readFileSync(join(cards, 'character-orc.card.json'), 'utf8')) as { title: string };
    duplicate.title = 'Duplicate orc';
    writeFileSync(join(cards, 'zz-duplicate.card.json'), JSON.stringify(duplicate));
    const index = await buildIndex(root);
    await writeIndex(root, index);
    expect((await loadIdIndex(root, [ORC])).cards[0]).toEqual(index.cards.filter((card) => card.id === ORC).at(-1));
  });

  it('falls back when the sidecar belongs to an index on another device', async () => {
    const root = libraryCopy();
    await writeIndex(root, await buildIndex(root));
    const db = new DatabaseSync(join(root, 'index/cards.ids.sqlite'));
    const row = db.prepare('SELECT value FROM meta').get() as { value: string };
    const meta = JSON.parse(row.value) as { dev: number };
    meta.dev += 1;
    db.prepare('UPDATE meta SET value = ?').run(JSON.stringify(meta));
    db.close();
    expect((await loadIdIndex(root, [ORC])).cards.length).toBeGreaterThan(1);
  });

  it('builds a large offset table in a worker', async () => {
    const root = libraryCopy();
    const index = await buildIndex(root);
    await writeIndex(root, index);
    const db = new DatabaseSync(join(root, 'index/cards.ids.sqlite'), { readOnly: true });
    const entry = db.prepare('SELECT id, offset, length FROM cards WHERE id = ?').get(ORC) as {
      id: string;
      offset: number;
      length: number;
    };
    db.close();
    await writeIdIndex(root, index, Array(1000).fill(entry), await stat(join(root, 'index/cards.index.json')));
    expect((await loadIdIndex(root, [ORC])).cards[0]?.id).toBe(ORC);
  }, 30000);
});
