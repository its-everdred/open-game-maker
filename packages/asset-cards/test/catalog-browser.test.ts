import { expect, it } from 'vitest';

import { browserMatches, catalogBrowserPath } from '../src/catalog-browser.js';
import type { CatalogAsset } from '../src/catalog.js';

const model = (pack: string, fields: Partial<CatalogAsset> = {}) =>
  ({
    id: pack,
    kind: 'model',
    type: 'monster',
    style: 'isometric-2d',
    pack: { id: pack, title: pack },
    ...fields,
  }) as CatalogAsset;

it('groups SSI sub-packs and custom assets under Pixel art, and facets flat isometric art', () => {
  const monster = model('smallscaleint-2d-hd-undead-pack-1');
  const extra = model('dusk-helm-generated', { style: 'pixel-art', type: 'item' });
  expect(catalogBrowserPath(monster).map(({ id }) => id)).toEqual(['visual', 'pixel', 'smallscaleint', 'monsters']);
  expect(catalogBrowserPath(extra, 'smallscaleint').map(({ id }) => id)).toEqual([
    'visual',
    'pixel',
    'smallscaleint',
    'items',
  ]);
  expect(browserMatches(monster, { path: ['visual', 'pixel', 'smallscaleint'], view: 'iso' })).toBe(true);
  expect(browserMatches(monster, { path: ['visual', 'pixel', 'smallscaleint'], view: 'side' })).toBe(false);
});

it('puts bundled animations in the same style family as its models', () => {
  const rig = model('kaykit-adventurers', { style: 'chunky-low-poly', type: 'character' });
  const movement = model('kaykit-character-animations', {
    kind: 'animation',
    style: 'chunky-low-poly',
    type: 'movement',
  });
  expect(catalogBrowserPath(rig).map(({ id }) => id)).toEqual(['visual', 'lowpoly', 'kaykit', 'characters']);
  expect(catalogBrowserPath(movement).map(({ id }) => id)).toEqual(['animation', 'lowpoly', 'kaykit', 'movement']);
});
