import { describe, expect, it } from 'vitest';

import { groupSoundPacks, soundLength, soundQuery, defaultSoundFilters } from './sound-catalog';

const packs = [
  { id: 's1', title: 'Pack 10 Night', vendor: 'sidetrax' },
  { id: 's2', title: 'Pack 2 Dawn', vendor: 'sidetrax' },
  { id: 'k1', title: 'Music Loops', vendor: 'kenney' },
  { id: 'h1', title: 'Humble Strings', vendor: 'humble-audio' },
];
const facets = { pack: { s1: 4, s2: 3, k1: 9, h1: 2, gone: 1 } };

describe('the Sound step list (#1693)', () => {
  it('groups matching packs under their artist, A–Z, with natural pack order', () => {
    const groups = groupSoundPacks(facets, packs, { artists: [], sort: 'az' });
    expect(groups.map(({ name }) => name)).toEqual(['Humble Audio', 'Kenney', 'Other', 'Sidetrax']);
    expect(groups.at(-1)!.packs.map(({ title, count }) => [title, count])).toEqual([
      ['Pack 2 Dawn', 3],
      ['Pack 10 Night', 4],
    ]);
  });

  it('keeps only the chosen artists and orders artists by pack count when sorted by artist', () => {
    expect(groupSoundPacks(facets, packs, { artists: ['Kenney'], sort: 'az' }).map(({ name }) => name)).toEqual([
      'Kenney',
    ]);
    expect(groupSoundPacks(facets, packs, { artists: [], sort: 'artist' })[0]!.name).toBe('Sidetrax');
  });

  it('filters effects by their type and music by genre', () => {
    expect(soundQuery({ ...defaultSoundFilters, genres: ['ambient'] }, ' rain ')).toEqual({
      use: 'in-game',
      kind: 'music',
      genre: ['ambient'],
      q: 'rain',
    });
    expect(soundQuery({ ...defaultSoundFilters, type: 'sfx', genres: ['ui'] }, '')).toEqual({
      use: 'in-game',
      kind: 'sfx',
      type: ['ui'],
    });
  });

  it('reads songs as minutes and short effects as seconds', () => {
    expect(soundLength(392)).toBe('6:32');
    expect(soundLength(0.7)).toBe('0.7 s');
    expect(soundLength(1)).toBe('1.0 s');
    expect(soundLength(undefined)).toBe('');
  });
});
