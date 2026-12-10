import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readStyleCollections } from '../src/catalog/style-collections.js';

it('reads only the top-level collections from an index with nested decoys and escaped text', async () => {
  const root = await mkdtemp(join(tmpdir(), 'style-collections-'));
  try {
    await mkdir(join(root, 'index'));
    await writeFile(
      join(root, 'index', 'cards.index.json'),
      JSON.stringify({
        version: 4,
        cards: [{ collections: { decoy: true }, text: '\\"collections\\":{}' }],
        collections: {
          example: { id: 't1:example@fixture', title: 'Curly } and "quotes"' },
          other: { id: 't1:other@fixture' },
        },
      }),
    );
    expect(await readStyleCollections(root, ['example'])).toEqual({
      example: { id: 't1:example@fixture', title: 'Curly } and "quotes"' },
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('rebuilds an obsolete index rather than trusting its collections', async () => {
  const root = await mkdtemp(join(tmpdir(), 'style-old-index-'));
  try {
    await mkdir(join(root, 'index'));
    await writeFile(
      join(root, 'index', 'cards.index.json'),
      JSON.stringify({ version: 1, collections: { obsolete: {} }, cards: [] }),
    );
    expect(await readStyleCollections(root, ['example'])).toEqual({});
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('rejects a non-object collections value instead of reading a later object', async () => {
  const root = await mkdtemp(join(tmpdir(), 'style-invalid-index-'));
  try {
    await mkdir(join(root, 'index'));
    await writeFile(
      join(root, 'index', 'cards.index.json'),
      JSON.stringify({ version: 4, collections: null, later: { wrong: {} }, cards: [] }),
    );
    expect(await readStyleCollections(root, ['example'])).toEqual({});
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
