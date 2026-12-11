import { describe, expect, it } from 'vitest';
import type { SceneDoc, ScenePackAdapter } from '@ogm/contracts/browser';
import { duplicate, erase, move, paint, rotate } from './edit';

const adapter: ScenePackAdapter = {
  id: 'models-3d',
  facings: () => [],
  placement: () => 'cell',
  snap: ({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }),
  brushes: () => [],
};

describe('3D scene objects', () => {
  it('places, moves, turns, copies and deletes a model without losing its identity', () => {
    const initial: SceneDoc = {
      schemaVersion: 1,
      game: 'game',
      scene: 'room',
      packAdapter: 'models-3d',
      bounds: { width: 4, height: 4 },
      layers: { objects: { kind: 'objects', order: 1 } },
      objects: {},
      hd2d: {},
    };
    const placed = paint(initial, adapter, 'objects', { x: 1, y: 1 }, 't1:kenney/wall');
    const id = Object.keys(placed.objects)[0]!;
    const ref = { layer: 'objects', cell: '1,1', objectId: id };
    expect(placed.objects[id]).toMatchObject({ asset: 't1:kenney/wall', pose: { x: 1, y: 1 } });
    const turned = rotate(placed, adapter, ref);
    expect(turned.objects[id]?.rotation).toBe(90);
    const moved = move(turned, adapter, ref, { x: 2, y: 1 });
    expect(moved.objects[id]?.pose).toMatchObject({ x: 2, y: 1 });
    const copy = duplicate(moved, adapter, { ...ref, cell: '2,1' });
    expect(Object.keys(copy.doc.objects)).toHaveLength(2);
    expect(copy.ref?.objectId).not.toBe(id);
    expect(Object.keys(erase(copy.doc, adapter, copy.ref!).objects)).toEqual([id]);
    expect(initial.objects).toEqual({});
  });
});
