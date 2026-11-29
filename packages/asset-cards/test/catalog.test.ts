import { describe, expect, it } from 'vitest';

import { buildCatalog, buildIndex, searchCatalog, searchCatalogPage } from '../src/index.js';
import { FIXTURE } from './helpers.js';

describe('asset catalogue projection', () => {
  it('keeps every catalogued pack, maps cards, and searches by facets and rights', async () => {
    const cards = await buildIndex(FIXTURE);
    const index = buildCatalog(cards, [
      { id: 'kenney-mini-dungeon', title: 'Mini Dungeon', vendor: 'Kenney' },
      { id: 'kenney-music-loops', title: 'Music Loops', vendor: 'Kenney' },
      { id: 'empty-pack', title: 'Empty' },
    ]);
    expect(index.packs.map((pack) => pack.id)).toEqual(
      expect.arrayContaining(['empty-pack', 'kenney-mini-dungeon', 'kenney-music-loops']),
    );
    const orc = index.assets.find((asset) => asset.id.includes('character-orc'))!;
    expect(orc.kind).toBe('model');
    expect(orc.rights).toMatchObject(cards.cards.find((card) => card.id === orc.id)!.resolved.rights);
    expect(orc.previews.thumb).toContain('/media/thumb');
    expect(orc.usedIn).toEqual([]);
    expect(searchCatalog(index, { words: 'orc', kind: 'model' }).map((asset) => asset.id)).toContain(orc.id);
    expect(searchCatalog(index, { words: 'orc', kind: 'music' })).toEqual([]);
    expect(searchCatalog(index, { words: 'orc', use: 'not-a-use' })).toEqual([]);
    expect(index.assets.some((asset) => asset.kind === 'music')).toBe(true);
  });

  it('filters and counts curated pack use tags so a tabletop filter spans every style', async () => {
    // Recast the fixture dungeon pack as a curated tabletop pack (data/pack-tags.json) beside an untagged one.
    const cards = await buildIndex(FIXTURE);
    const recast = (id: string) => id.replace('kenney-mini-dungeon', 'kenney-boardgame-pack');
    for (const card of cards.cards) {
      card.id = recast(card.id);
      if (card.collection) card.collection = recast(card.collection);
    }
    cards.collections = Object.fromEntries(
      Object.entries(cards.collections).map(([id, card]) => [recast(id), { ...card, id: recast(card.id) }]),
    );
    const index = buildCatalog(cards, [{ id: 'kenney-boardgame-pack' }, { id: 'kenney-music-loops' }]);
    expect(index.packs.find((pack) => pack.id === 'kenney-boardgame-pack')!.tags).toEqual(['use:tabletop']);
    expect(index.packs.find((pack) => pack.id === 'kenney-music-loops')!.tags).toEqual([]);
    const tabletop = searchCatalog(index, { tag: 'use:tabletop' });
    expect(tabletop.length).toBeGreaterThan(0);
    expect(tabletop.every((asset) => asset.pack.id === 'kenney-boardgame-pack')).toBe(true);
    expect(searchCatalog(index, { tag: 'use:tabletop', kind: 'music' })).toEqual([]);
    const page = searchCatalogPage(index, {}, 10);
    expect(page.facets.tag).toEqual({
      'use:tabletop': index.assets.filter((asset) => asset.pack.id === 'kenney-boardgame-pack' && !asset.cardType)
        .length,
    });
  });

  it('does not count the same broad and detailed collection totals twice', async () => {
    const cards = await buildIndex(FIXTURE);
    const collection = cards.cards.find((card) => card.id.startsWith('t1:kenney-mini-dungeon@'))!;
    collection.collection_info!.counts = { model: 10, 'model/character': 3 };
    const index = buildCatalog(cards, [{ id: 'kenney-mini-dungeon' }]);
    expect(index.packs[0]!.counts.model).toBe(10);
  });

  it('counts projected card assets when collection summaries omit them', async () => {
    const cards = await buildIndex(FIXTURE);
    const collection = cards.cards.find((card) => card.id.startsWith('t1:kenney-mini-dungeon@'))!;
    collection.collection_info!.counts = {};
    const index = buildCatalog(cards, [{ id: 'kenney-mini-dungeon' }]);
    expect(index.packs[0]!.counts.model).toBe(2);
  });

  it('includes reference-only map collections alongside packs', async () => {
    const cards = await buildIndex(FIXTURE);
    const catalogue = buildCatalog(cards, []);
    const maps = searchCatalog(catalogue, { kind: 'map' });
    expect(maps.map((asset) => asset.id)).toContain(
      't1:profantasy-cartographers-annual/example-dungeon-01@illustrative',
    );
    expect(maps[0]!.rights.uses).toContain('derive-layout');
    expect(searchCatalog(catalogue, { kind: 'map', use: 'in-game' })).toEqual([]);
  });

  it('searches card descriptions and normalizes plural query words', async () => {
    const cards = await buildIndex(FIXTURE);
    const orc = cards.cards.find((card) => card.id.includes('character-orc'))!;
    orc.describe = { ...orc.describe, description: 'An enchanted lantern', hints: ['caverns'] };
    const catalogue = buildCatalog(cards, [{ id: 'kenney-mini-dungeon' }]);
    expect(searchCatalog(catalogue, { words: 'lanterns cavern' }).map((asset) => asset.id)).toEqual([orc.id]);
  });

  it('keeps draft audio out of ordinary searches', async () => {
    const cards = await buildIndex(FIXTURE);
    const audio = cards.cards.find((card) => card.id.includes('infinite-descent'))!;
    audio.status = 'draft';
    const catalogue = buildCatalog(cards, [{ id: 'kenney-music-loops' }]);
    expect(catalogue.assets.some((asset) => asset.id === audio.id)).toBe(true);
    expect(searchCatalog(catalogue, {}).some((asset) => asset.id === audio.id)).toBe(false);
  });

  it('does not advertise previews for a card with no allowed uses', async () => {
    const cards = await buildIndex(FIXTURE);
    const orc = cards.cards.find((card) => card.id.includes('character-orc'))!;
    orc.resolved.rights.uses = [];
    const catalogue = buildCatalog(cards, [{ id: 'kenney-mini-dungeon' }]);
    expect(catalogue.assets.find((asset) => asset.id === orc.id)?.previews).toEqual({});
  });

  it('keeps character relevance and collection discovery across pages', async () => {
    const cards = await buildIndex(FIXTURE);
    const original = cards.cards.find((card) => card.id.includes('character-orc'))!;
    const parent = cards.collections[original.collection!]!;
    parent.title = 'Needle collection';
    const distractors = Array.from({ length: 12 }, (_, n) => ({
      ...original,
      id: `t1:kenney-mini-dungeon/a-${String(n).padStart(2, '0')}@2.0`,
      title: 'Other prop',
      subkind: 'prop',
      describe: { ...original.describe, description: 'needle' },
    }));
    const character = { ...original, id: 't1:kenney-mini-dungeon/z-needle@2.0', title: 'Needle', subkind: 'character' };
    cards.cards = [parent, ...distractors, character];
    const catalogue = buildCatalog(cards, [{ id: 'kenney-mini-dungeon' }]);
    const ids: string[] = [];
    let cursor: string | undefined;
    do {
      const page = searchCatalogPage(catalogue, { words: 'needle', use: 'in-game' }, 3, cursor);
      ids.push(...page.assets.map((asset) => asset.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(ids[0]).toBe(character.id);
    expect(ids).toHaveLength(14);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(parent.id);
    expect(
      searchCatalogPage(catalogue, { words: 'needle', kind: 'model', use: 'in-game' }, 20).assets.some(
        (asset) => asset.id === parent.id && asset.kinds?.includes('model'),
      ),
    ).toBe(true);
    expect(
      searchCatalogPage(catalogue, { words: 'needle', kind: 'music', use: 'in-game' }, 20).assets.some(
        (asset) => asset.id === parent.id,
      ),
    ).toBe(false);
  });

  it('keeps collections with no classified kinds searchable', async () => {
    const cards = await buildIndex(FIXTURE);
    const parent = cards.collections['t1:kenney-mini-dungeon@2.0']!;
    parent.title = 'Unclassified collection';
    parent.collection_info!.counts = {};
    const catalogue = buildCatalog(cards, [{ id: 'kenney-mini-dungeon' }]);
    const found = searchCatalogPage(catalogue, { words: 'unclassified', use: 'in-game' }, 10).assets;
    expect(found).toContainEqual(
      expect.objectContaining({ id: parent.id, cardType: 'collection', kind: null, kinds: [] }),
    );
  });

  it('keeps sprite searches inclusive of tile and sheet cards', async () => {
    const cards = await buildIndex(FIXTURE);
    const original = cards.cards.find((card) => card.id.includes('character-orc'))!;
    const tile = {
      ...original,
      id: 't1:kenney-mini-dungeon/tile@2.0',
      kind: 'sprite' as const,
      subkind: 'tile' as const,
    };
    const sheet = {
      ...original,
      id: 't1:kenney-mini-dungeon/sheet@2.0',
      kind: 'sprite' as const,
      subkind: 'sheet' as const,
    };
    cards.cards.push(tile, sheet);
    const catalogue = buildCatalog(cards, [{ id: 'kenney-mini-dungeon' }]);
    const spriteIds = searchCatalog(catalogue, { kind: 'sprite' }).map((asset) => asset.id);
    expect(spriteIds).toEqual(expect.arrayContaining([tile.id, sheet.id]));
    expect(searchCatalog(catalogue, { kind: 'tile' }).map((asset) => asset.id)).toContain(tile.id);
    expect(searchCatalog(catalogue, { kind: 'tile' }).map((asset) => asset.id)).not.toContain(sheet.id);
  });
});
