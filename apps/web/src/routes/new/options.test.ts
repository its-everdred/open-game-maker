import { describe, expect, it } from 'vitest';

import { AUDIO_STYLES, GENRE_SUGGESTED_TAGS, PACK_USE_TAGS, suggestedTagsFor } from '@ogm/contracts/browser';

import { STEP_ORDER, STATIC_STEPS, audioDirectionFrom, scopeChoicesFrom, viewsFor } from './options';

describe('new game options', () => {
  it('retains supported step keys and pick limits', () => {
    expect(STEP_ORDER).toEqual([
      'genre',
      'vibe',
      'family',
      'sound',
      'world',
      'players',
      'view',
      'adjust',
      'summary',
      'fonts',
      'talk',
    ]);
    expect(STATIC_STEPS.genre.options).toHaveLength(15);
    expect(STATIC_STEPS.genre.max).toBe(3);
    expect(STATIC_STEPS.vibe.options).toHaveLength(11);
    expect(STATIC_STEPS.world.options).toHaveLength(11);
    expect(STATIC_STEPS.players.options.map(({ id }) => id)).toEqual(['single', 'multi']);
  });

  it('offers Tabletop, which suggests tabletop packs, and maps only offered genres to known tags', () => {
    const genres = STATIC_STEPS.genre.options.map(({ id }) => id);
    const tags = PACK_USE_TAGS.map(({ id }) => id);

    expect(STATIC_STEPS.genre.options).toContainEqual({ id: 'tabletop', label: 'Tabletop' });
    expect(suggestedTagsFor(['rpg', 'tabletop'])).toEqual(['use:tabletop']);
    expect(suggestedTagsFor(['rpg'])).toEqual([]);
    for (const [genre, suggested] of Object.entries(GENRE_SUGGESTED_TAGS)) {
      expect(genres).toContain(genre);
      for (const tag of suggested ?? []) expect(tags).toContain(tag);
    }
  });

  it('filters views to both the selected family and genre defaults', () => {
    expect(viewsFor(['iso', 'follow'], ['platformer'])).toEqual(['follow']);
    expect(viewsFor(['iso', 'follow'], ['rhythm'])).toEqual(['iso', 'follow']);
  });

  it('uses a supported family view when the prototype flow does not ask for one', () => {
    expect(scopeChoicesFrom({ genre: { picks: ['platformer'] } }, ['iso', 'follow']).pov).toBe('follow');
    expect(scopeChoicesFrom({ view: { picks: ['iso'] } }, ['follow']).pov).toBe('iso');
  });

  it('records the actual rendered pack selection alongside a supported family', () => {
    expect(
      scopeChoicesFrom({ family: { picks: ['pack-leartes-example'] } }, [], undefined, {
        id: 'pack-leartes-example',
        packs: ['leartes-example'],
      }),
    ).toMatchObject({
      family: 'photoreal',
      visualOption: { id: 'pack-leartes-example', packs: ['leartes-example'] },
    });
  });

  it('carries the selected fonts into the scope choices', () => {
    const fonts = { title: { assetId: 't1:fonts/title@1', bold: true, italic: false } };
    expect(scopeChoicesFrom({}, [], fonts).fonts).toEqual(fonts);
    expect(scopeChoicesFrom({}).fonts).toBeUndefined();
  });

  it('serializes multi-picks and Other text into the landed scope contract', () => {
    expect(
      scopeChoicesFrom({
        genre: { picks: ['adventure', 'rpg'], other: 'delivery' },
        vibe: { picks: ['cozy'] },
        family: { picks: ['smallscaleint'] },
        world: { picks: ['sky'], other: 'rope bridges' },
        players: { picks: ['multi'] },
        view: { picks: ['iso'] },
      }),
    ).toEqual({
      genre: 'Adventure, RPG',
      vibe: 'Cozy',
      family: 'smallscaleint',
      world: 'Sky islands',
      players: 'multi',
      pov: 'iso',
      other: 'genre: delivery\nworld: rope bridges',
    });
  });

  it('turns a picked sound tile into the contract audio direction', () => {
    const style = AUDIO_STYLES[0]!;
    expect(audioDirectionFrom({ sound: { picks: [style.id] } })).toEqual({ style: style.style, mood: style.mood });
    expect(audioDirectionFrom({ sound: { picks: ['unknown'], other: 'drums made of rain' } })).toEqual({
      other: 'drums made of rain',
    });
    expect(audioDirectionFrom({})).toBeUndefined();
    expect(audioDirectionFrom({ sound: { picks: [] } })).toBeUndefined();
    expect(
      scopeChoicesFrom({
        genre: { picks: ['platformer'] },
        vibe: { picks: ['cozy'] },
        family: { picks: ['chunky-low-poly'] },
        sound: { picks: [style.id], other: 'light as air' },
        world: { picks: ['forest'] },
        players: { picks: ['single'] },
        view: { picks: ['iso'] },
      }),
    ).toMatchObject({ audio: { style: style.style, mood: style.mood, other: 'light as air' } });
  });
});
