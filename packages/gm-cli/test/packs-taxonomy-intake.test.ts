import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { AssetCard } from '@ogm/contracts';
import { expect, it } from 'vitest';
import { publishCards } from '../src/packs/importer-publish.js';

it('writes an ID-based taxonomy assignment when intake publishes cards', async () => {
  const root = await mkdtemp(join(tmpdir(), 'intake-taxonomy-'));
  const fixture = fileURLToPath(
    new URL('../../asset-cards/test/fixtures/library/packs/kenney-mini-dungeon/', import.meta.url),
  );
  try {
    const collection = JSON.parse(await readFile(join(fixture, 'collection.card.json'), 'utf8')) as AssetCard;
    const card = JSON.parse(await readFile(join(fixture, 'cards/character-orc.card.json'), 'utf8')) as AssetCard;
    await publishCards(root, { collection, assets: [card], validationErrors: [] }, async (path, value) => {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, JSON.stringify(value));
    });
    const result = JSON.parse(await readFile(join(root, 'taxonomy.v1.json'), 'utf8'));
    expect(result).toMatchObject({
      version: 1,
      source: expect.stringMatching(/^[a-f0-9]{64}$/),
      assets: [{ id: card.id, pack: 'kenney-mini-dungeon', type: 'visual', look: 'low-poly' }],
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
