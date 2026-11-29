import { describe, expect, it } from 'vitest';

import { buildCatalog, buildIndex, searchCatalog } from '../src/index.js';
import { FIXTURE } from './helpers.js';

describe('catalogue game-lock filter', () => {
  it('keeps Sprite Forge cards from an uncatalogued pack and admits them by their own set', async () => {
    const cards = await buildIndex(FIXTURE);
    const base = cards.cards.find((card) => card.id.includes('character-orc'))!;
    const made = {
      ...base,
      id: 't1:smallscaleint-generated/rock@1',
      title: 'Rock',
      generated: true,
      resolved: { ...base.resolved, set: 'smallscaleint', style_family: 'pixel-art' },
    };
    const index = buildCatalog({ ...cards, cards: [...cards.cards, made] }, [{ id: 'kenney-mini-dungeon' }]);
    const ids = (lock: Parameters<typeof searchCatalog>[1]) => searchCatalog(index, lock).map((asset) => asset.id);
    expect(ids({ words: 'rock', gameFamily: 'pixel-art', gameSets: ['smallscaleint'] })).toEqual([made.id]);
    expect(ids({ words: 'rock', gameFamily: 'pixel-art', gameSets: ['other-set'] })).toEqual([]);
    expect(ids({ words: 'orc', gameFamily: 'pixel-art' })).not.toContain(base.id);
    expect(ids({ words: 'orc', gameFamily: 'chunky-low-poly' })).toContain(base.id);
  });
});
