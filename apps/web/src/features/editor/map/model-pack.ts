import { cellAt, cellCenter, sceneExtent } from '@gm/pack-smallscaleint/scene';
import { SCENE_MODEL_PACK_ADAPTER, type SceneDoc, type ScenePackAdapter } from '@ogm/contracts/browser';
import type { MapPack, SceneDrawPiece } from './pack';

/** Grid placement for model scenes. Games still own model loading, collision and generation. */
export const modelSceneAdapter: ScenePackAdapter = {
  id: SCENE_MODEL_PACK_ADAPTER,
  facings: () => [],
  placement: () => 'cell',
  snap: ({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }),
  brushes: () => [],
};

export function modelPack(doc: SceneDoc): MapPack {
  let layer = Object.entries(doc.layers).find(([, value]) => value.kind === 'objects')?.[0];
  if (!layer) {
    layer = 'objects';
    for (let suffix = 2; doc.layers[layer]; suffix++) layer = `objects-${suffix}`;
  }
  const bounded = (scene: SceneDoc): SceneDoc =>
    scene.bounds ? scene : { ...scene, bounds: { width: 16, height: 16 } };
  return {
    adapter: modelSceneAdapter,
    groups: [layer],
    layerFor: () => layer,
    anchorY: 110,
    cellAt: (scene, point) => cellAt(bounded(scene), point),
    cellCenter: (scene, point) => cellCenter(bounded(scene), point.x, point.y),
    extent: (scene) => sceneExtent(bounded(scene)),
    draw: (scene) =>
      Object.entries(scene.objects)
        .flatMap(([id, object]): SceneDrawPiece[] => {
          if (scene.layers[object.layer]?.visible === false) return [];
          const { x, y, elevation = 0 } = object.pose;
          const turn = ((Math.round((object.rotation ?? 0) / 90) % 4) + 4) % 4;
          return [
            {
              unit: `object:${id}`,
              layer: object.layer,
              cell: `${x},${y}`,
              x,
              y,
              asset: object.asset,
              facing: ['E', 'N', 'W', 'S'][turn]!,
              center: cellCenter(bounded(scene), x, y, elevation),
              anchorY: 110,
              depth: x + y + (scene.layers[object.layer]?.order ?? 0) / 100,
              floor: false,
            },
          ];
        })
        .sort((a, b) => a.depth - b.depth),
  };
}
