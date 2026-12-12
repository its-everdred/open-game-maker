// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import type { SceneDoc } from '@ogm/contracts/browser';
import { afterEach, expect, it, vi } from 'vitest';
import type { MapCanvas as MapCanvasComponent, MapPointer } from './MapCanvas';

const canvas = vi.hoisted(() => ({ current: undefined as unknown as Parameters<typeof MapCanvasComponent>[0] }));
const scene: SceneDoc = {
  schemaVersion: 1,
  game: 'game',
  scene: 'drag-test',
  packAdapter: 'models-3d',
  layers: { objects: { kind: 'objects', order: 0 } },
  objects: { wall: { asset: 'wall', layer: 'objects', pose: { x: 4, y: 4 } } },
  hd2d: {},
};

vi.mock('../api', () => ({
  getEditorScene: vi.fn().mockImplementation(async () => ({ rev: 1, doc: structuredClone(scene), sprites: {} })),
  saveEditorScene: vi.fn(),
}));
vi.mock('../sfx', () => ({ editorSfx: vi.fn() }));
vi.mock('../SceneryThumbnail', () => ({ SceneryThumbnail: () => null }));
vi.mock('./MapCanvas', () => ({
  MapCanvas: (props: Parameters<typeof MapCanvasComponent>[0]) => {
    canvas.current = props;
    return <div />;
  },
}));

import { modelPack } from './model-pack';
import { MapEditor } from './MapEditor';

afterEach(() => {
  cleanup();
  canvas.current = undefined as unknown as Parameters<typeof MapCanvasComponent>[0];
  vi.unstubAllGlobals();
});

it('selects a tall model without moving it, and drags from the point where it was grabbed', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  render(<MapEditor gameId="game" scene="drag-test" />);
  await screen.findByRole('button', { name: 'Saved' });
  const pack = modelPack(scene);
  const center = pack.cellCenter(scene, { x: 4, y: 4 });
  const point = { x: center.x, y: center.y - 64 };
  const start: MapPointer = {
    point,
    cell: pack.cellAt(scene, point),
    pick: { layer: 'objects', cell: '4,4', objectId: 'wall' },
  };
  await act(async () => {
    canvas.current.onPress(start);
    canvas.current.onRelease(start);
  });
  expect(canvas.current.doc.objects.wall!.pose).toEqual({ x: 4, y: 4 });
  expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();

  const dest = pack.cellCenter(scene, { x: 5, y: 4 });
  const draggedPoint = { x: point.x + dest.x - center.x, y: point.y + dest.y - center.y };
  const end: MapPointer = { point: draggedPoint, cell: pack.cellAt(scene, draggedPoint) };
  await act(async () => {
    canvas.current.onPress(start);
    canvas.current.onDrag(end);
    canvas.current.onRelease(start);
  });
  expect(canvas.current.doc.objects.wall!.pose).toEqual({ x: 4, y: 4 });
  await act(async () => {
    canvas.current.onPress(start);
    canvas.current.onDrag(end);
    canvas.current.onRelease(end);
  });
  expect(canvas.current.doc.objects.wall!.pose).toEqual({ x: 5, y: 4 });
});
