import { describe, expect, it } from 'vitest';

import { classifyTaxonomy, taxonomyTree } from '../src/taxonomy.js';

describe('asset taxonomy', () => {
  it('keeps a pixel-art view separate from the SmallScaleInt family', () => {
    expect(
      classifyTaxonomy({
        id: 'sprite',
        pack: 'ssi',
        kind: 'sprite',
        subkind: 'character',
        styleFamily: 'isometric-2d',
        set: 'smallscaleint',
        pixelArt: true,
        drawnView: 'topdown',
        license: 'CC0-1.0',
      }),
    ).toMatchObject({
      type: 'visual',
      look: 'pixel-art',
      family: 'smallscaleint',
      content: 'characters',
      views: ['topdown'],
      cameras: [],
      license: 'CC0-1.0',
    });
  });

  it('uses authored audio metadata without inventing genres or an ambience classification', () => {
    expect(
      classifyTaxonomy({
        id: 'rain',
        pack: 'sounds',
        kind: 'audio',
        subkind: 'ambience',
        genres: ['ambient'],
        moods: ['calm'],
      }),
    ).toMatchObject({ type: 'audio', audioKind: 'ambience', audioStyles: ['ambient', 'calm'] });
    expect(classifyTaxonomy({ id: 'unknown', pack: 'sounds', kind: 'audio' })).toMatchObject({
      type: 'audio',
      audioKind: null,
      audioStyles: [],
    });
    expect(classifyTaxonomy({ id: 'track', pack: 'sounds', kind: 'audio', subkind: 'music/track' }).audioKind).toBe(
      'music',
    );
    expect(classifyTaxonomy({ id: 'impact', pack: 'sounds', kind: 'audio', subkind: 'sfx/impact' }).audioKind).toBe(
      'sfx',
    );
  });

  it('does not equate all creatures with monsters', () => {
    expect(classifyTaxonomy({ id: 'pet', pack: 'a', kind: 'model', subkind: 'creature' }).content).toBeNull();
    expect(
      classifyTaxonomy({ id: 'boss', pack: 'a', kind: 'model', subkind: 'creature', roles: ['boss'] }).content,
    ).toBe('monsters');
  });

  it('treats 3D viewpoints as camera choices and does not infer absent pixel views', () => {
    expect(
      classifyTaxonomy({ id: 'model', pack: 'kaykit', kind: 'model', styleFamily: 'chunky-low-poly', pov: ['iso'] }),
    ).toMatchObject({ look: 'low-poly', views: [], cameras: ['iso'] });
    expect(classifyTaxonomy({ id: 'sprite', pack: 'p', kind: 'sprite', pixelArt: true, pov: ['iso'] })).toMatchObject({
      look: 'pixel-art',
      views: [],
    });
  });

  it('counts assets once in a branch, honours allowed ids, and makes view a hard filter', () => {
    const entries = [
      classifyTaxonomy({ id: 'one', pack: 'a', kind: 'sprite', pixelArt: true, set: 'ssi', drawnView: 'iso' }),
      classifyTaxonomy({ id: 'two', pack: 'b', kind: 'sprite', pixelArt: true, set: 'ssi', drawnView: 'side' }),
      classifyTaxonomy({ id: 'three', pack: 'b', kind: 'sprite', pixelArt: true, set: 'ssi' }),
    ];
    expect(taxonomyTree(entries, { allowedIds: new Set(['one', 'three']) }).total).toBe(2);
    expect(taxonomyTree(entries, { view: 'iso' }).total).toBe(1);
    expect(taxonomyTree(entries, { view: 'topdown' }).total).toBe(0);
    expect(taxonomyTree(entries, { view: 'side' }).total).toBe(1);
    expect(taxonomyTree(entries).total).toBe(3);
  });
});
