import { describe, expect, it } from 'vitest';
import { drillParams, readFilters, resolveBrowse, scopeQuery, styleCards, typeTitle } from './browse';

const titles = { pack: (id: string) => (id === 'kaykit' ? 'KayKit' : id) };
const at = (search: string) => resolveBrowse(new URLSearchParams(search), titles);

describe('catalogue browse path', () => {
  it("starts at the top groups and drills Art → 3D → Low poly → KayKit to that pack's assets", () => {
    expect(at('').view).toMatchObject({
      level: 'groups',
      groups: [{ id: 'art' }, { id: 'audio' }, { id: 'interface' }],
    });
    expect(at('at=art').view).toMatchObject({ level: 'groups', groups: [{ id: '2d' }, { id: '3d' }] });
    expect(at('at=3d').view.level).toBe('styles');
    expect(at('at=3d&style=low-poly').view.level).toBe('packs');
    const leaf = at('at=3d&style=low-poly&pack=kaykit');
    expect(leaf.view.level).toBe('assets');
    expect(leaf.title).toBe('KayKit');
    expect(leaf.scope).toEqual({
      kind: ['model', 'animation'],
      style: ['simple-low-poly', 'chunky-low-poly', 'detailed-low-poly'],
      pack: ['kaykit'],
    });
    expect(leaf.trail.map((crumb) => [crumb.title, `${crumb.params}`])).toEqual([
      ['Catalogue', ''],
      ['Art', 'at=art'],
      ['3D', 'at=3d'],
      ['Low poly', 'at=3d&style=low-poly'],
    ]);
  });

  it('lists audio packs under each sound group, interface sounds being UI sound effects', () => {
    expect(at('at=music').view.level).toBe('types');
    expect(at('at=music&sub=loop')).toMatchObject({
      view: { level: 'audio' },
      scope: { kind: ['music'], type: ['loop'] },
    });
    expect(at('at=music&sub=all').scope).toEqual({ kind: ['music'] });
    expect(at('at=ui-sounds')).toMatchObject({ view: { level: 'audio' }, scope: { kind: ['sfx'], type: ['ui'] } });
  });

  it('drops filters and later steps when drilling, keeping the game rig', () => {
    const params = new URLSearchParams('at=3d&style=pixel&pack=x&ftype=prop&rig=hero');
    expect(`${drillParams(params, 'style', 'low-poly')}`).toBe('at=3d&style=low-poly&rig=hero');
  });
});

describe('catalogue filters', () => {
  it('narrows inside the browse scope and never widens it', () => {
    const scope = { kind: ['model', 'animation'], pack: ['kaykit'] };
    const filters = readFilters(new URLSearchParams('fkind=animation&fkind=sprite&ftype=character&ftype=road'));
    expect(scopeQuery(scope, filters, 'barrel')).toEqual({
      q: 'barrel',
      kind: ['animation'],
      pack: ['kaykit'],
      type: ['character', 'road'],
    });
    // A filter whose every choice lies outside the scope falls back to the scope.
    expect(scopeQuery(scope, { kind: ['music'] }, '').kind).toEqual(['model', 'animation']);
  });

  it("counts one filter's choices without that filter, so a second choice stays offered", () => {
    const filters = { kind: ['model'], type: ['character'] };
    expect(scopeQuery({}, filters, '', 'type')).toEqual({ q: '', kind: ['model'] });
  });
});

it('sums low-poly families into one style card and gathers unstyled assets as Other', () => {
  expect(styleCards({ 'chunky-low-poly': 3, 'simple-low-poly': 2, none: 4, any: 1, 'pixel-art': 0, odd: 1 })).toEqual([
    { id: 'low-poly', title: 'Low poly', count: 5 },
    { id: 'other', title: 'Other', count: 5 },
    { id: 'odd', title: 'odd', count: 1 },
  ]);
});

it('names types in the plural', () => {
  expect([typeTitle('character'), typeTitle('road'), typeTitle('ui'), typeTitle('body'), typeTitle('box')]).toEqual([
    'Characters',
    'Roads',
    'Interface',
    'Bodies',
    'Boxes',
  ]);
});
