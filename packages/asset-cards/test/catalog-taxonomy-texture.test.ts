import { expect, it } from 'vitest';

import { buildCatalog, buildIndex, catalogTaxonomy, catalogTaxonomyPage, catalogTaxonomyTree } from '../src/index.js';
import { sourceFileKind } from '../src/catalog-kind.js';
import { FIXTURE } from './helpers.js';

it('includes texture cards in the taxonomy tree and its paginated assets', async () => {
  const cards = await buildIndex(FIXTURE);
  const card = cards.cards.find((entry) => entry.id.includes('character-orc'))!;
  card.kind = 'texture';
  card.subkind = 'material';
  const catalogue = buildCatalog(cards, [{ id: 'kenney-mini-dungeon' }]);
  const asset = catalogue.assets.find((entry) => entry.id === card.id);
  expect(asset?.kind).toBe('texture');
  const assignment = catalogTaxonomy(asset!);
  expect(assignment.type).toBe('visual');
  const tree = await catalogTaxonomyTree(catalogue, { all: true });
  expect(tree.nodes.find((node) => node.id === 'visual')?.count).toBeGreaterThan(0);
  const page = await catalogTaxonomyPage(
    catalogue,
    { all: true },
    {
      type: 'visual',
      pack: 'kenney-mini-dungeon',
      look: assignment.look ?? 'unknown',
      family: assignment.family ?? 'unknown',
      content: assignment.content ?? 'unknown',
    },
    100,
  );
  expect(page.assets.map((entry) => entry.id)).toContain(card.id);
}, 120_000);

it.each(['.aif', '.aiff', '.opus'])('includes uncarded %s audio in the catalogue', (extension) => {
  expect(sourceFileKind(`tracks/theme${extension}`, { id: 'music-pack' })).toBe('music');
});
