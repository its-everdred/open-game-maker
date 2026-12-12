import { describe, expect, it } from 'vitest';

import { artistName, facetValues, soundLength, soundQuery } from './sound-catalog';

describe('the sound browser', () => {
  it('names vendors and orders the catalogue facets by count', () => {
    expect(artistName('humble-audio')).toBe('Humble Audio');
    expect(facetValues({ pack: { a: 4, b: 6, c: 0 } }, 'pack')).toEqual([
      { value: 'b', count: 6 },
      { value: 'a', count: 4 },
    ]);
  });

  it('filters effects by their type and music by genre', () => {
    expect(soundQuery('music', 'ambient', ' rain ')).toEqual({
      use: 'in-game',
      kind: 'music',
      genre: 'ambient',
      q: 'rain',
    });
    expect(soundQuery('sfx', 'ui', '')).toEqual({
      use: 'in-game',
      kind: 'sfx',
      type: 'ui',
    });
  });

  it('reads songs as minutes and short effects as seconds', () => {
    expect(soundLength(392)).toBe('6:32');
    expect(soundLength(0.7)).toBe('0.7 s');
    expect(soundLength(1)).toBe('1.0 s');
    expect(soundLength(undefined)).toBe('');
  });
});
