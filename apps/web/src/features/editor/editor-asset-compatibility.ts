import { catalogueMediaUrl, type Asset } from '../../routes/catalogue/api';

type EditorAssetKind = 'animation' | 'music' | 'sfx';

/** The catalogue and picker must agree on which assets can actually be previewed and used in a slot. */
export function editorAssetCompatible(asset: Asset, kind: EditorAssetKind, rigId?: string): boolean {
  const ownClips = kind === 'animation' && !!rigId && asset.kind === 'model' && asset.rigId === rigId;
  if (!ownClips && (asset.kind !== kind || (rigId && asset.targetRigId !== rigId))) return false;
  if (!catalogueMediaUrl(asset.previews.source ?? asset.previews.loop ?? asset.previews.clip)) return false;
  return kind !== 'animation' || (asset.clips?.length ?? 0) > 0;
}
