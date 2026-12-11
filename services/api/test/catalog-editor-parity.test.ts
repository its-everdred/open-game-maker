import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { buildCatalog, buildIndex, searchCatalogPage, type CatalogAsset } from '@ogm/asset-cards';
import { editorAssetCompatible } from '../../../apps/web/src/features/editor/editor-asset-compatibility';

it('applies the same editor compatibility rules before API paging and in the picker', async () => {
  const root = fileURLToPath(new URL('../../../packages/asset-cards/test/fixtures/library', import.meta.url));
  const catalogue = buildCatalog(await buildIndex(root), [{ id: 'kenney-mini-dungeon' }]);
  const template = catalogue.assets.find((asset) => asset.cardType !== 'collection')!;
  const base = {
    ...template,
    previews: { source: '/api/catalog/media/asset' },
    clips: [{ name: 'move', duration_s: 1 }],
  };
  const candidate = (id: string, value: Partial<CatalogAsset>): CatalogAsset => ({ ...base, id, ...value });
  catalogue.assets = [
    candidate('music', { kind: 'music' }),
    candidate('sound', { kind: 'sfx', previews: { source: '/api/catalog/media/sound' } }),
    candidate('clip', { kind: 'animation', targetRigId: 'rig:hero' }),
    candidate('model', { kind: 'model', rigId: 'rig:hero' }),
    candidate('wrong-rig', { kind: 'animation', targetRigId: 'rig:other' }),
    candidate('missing-clip', { kind: 'animation', targetRigId: 'rig:hero', clips: [] }),
    candidate('missing-source', { kind: 'music', previews: {} }),
    candidate('preview-only', { kind: 'music', previews: { loop: '/api/catalog/media/preview' } }),
    candidate('animation-preview-only', {
      kind: 'animation',
      targetRigId: 'rig:hero',
      previews: { clip: '/api/catalog/media/preview' },
    }),
    candidate('unsafe-source', { kind: 'music', previews: { source: '/api/catalog/../private' } }),
    candidate('unindexed', { kind: 'music', unindexed: true }),
    candidate('collection', { kind: 'music', cardType: 'collection' }),
  ];
  for (const [editorKind, editorRig] of [
    ['music', undefined],
    ['sfx', undefined],
    ['animation', undefined],
    ['animation', 'rig:hero'],
  ] as const) {
    const web = catalogue.assets
      .filter((asset) => editorAssetCompatible(asset, editorKind, editorRig))
      .map((asset) => asset.id)
      .sort();
    const api = searchCatalogPage(catalogue, { editorKind, editorRig }, 100)
      .assets.map((asset) => asset.id)
      .sort();
    expect(api, `${editorKind} ${editorRig ?? ''}`).toEqual(web);
    expect(api).not.toContain('preview-only');
    expect(api).not.toContain('animation-preview-only');
  }
});
