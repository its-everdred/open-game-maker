import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import { logoLookReferences } from '../../src/new-game/logo-broker.js';

const fixture = new URL(
  '../../../../packages/asset-cards/test/fixtures/library/packs/kenney-mini-dungeon/',
  import.meta.url,
);

it('excludes quarantined or rejected assets and assets from rejected collections', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ogm-logo-refs-'));
  try {
    const [collection, asset] = await Promise.all([
      readFile(new URL('collection.card.json', fixture), 'utf8'),
      readFile(new URL('cards/wall.card.json', fixture), 'utf8'),
    ]);
    for (const [pack, collectionStatus, assetStatuses] of [
      ['kenney-mini-dungeon', 'tagged', ['tagged', 'quarantined', 'rejected']],
      ['kenney-mini-characters', 'rejected', ['tagged']],
    ] as const) {
      const directory = join(root, 'packs', pack);
      await mkdir(join(directory, 'cards'), { recursive: true });
      await writeFile(
        join(directory, 'collection.card.json'),
        JSON.stringify({
          ...JSON.parse(collection.replaceAll('kenney-mini-dungeon', pack)),
          status: collectionStatus,
        }),
      );
      await writeFile(join(directory, 'icon.png'), 'synthetic collection image');
      for (const status of assetStatuses) {
        const image = `wall-${status}.png`;
        await writeFile(
          join(directory, 'cards', `${status}.card.json`),
          JSON.stringify({
            ...JSON.parse(asset.replaceAll('kenney-mini-dungeon', pack).replace('/wall@', `/wall-${status}@`)),
            status,
            previews: { thumb: `packs/${pack}/${image}` },
          }),
        );
        await writeFile(join(directory, image), 'synthetic asset image');
      }
    }
    const activePack = join(await realpath(root), 'packs', 'kenney-mini-dungeon');
    expect(await logoLookReferences(root, 'kenney-colormap')).toEqual([
      join(activePack, 'icon.png'),
      join(activePack, 'wall-tagged.png'),
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
