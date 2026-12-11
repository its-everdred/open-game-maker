import { useQuery } from '@tanstack/react-query';
import { EditorPicker, type EditorPickerAsset, type EditorAssetSelection } from '../../components/glass';
import { api } from '../../lib/api/client';
import { useSession } from '../../lib/api/session';
import { catalogueMediaUrl, previewUrl, type Asset } from '../../routes/catalogue/api';
import type { ControlContext } from './Inspector';

export function EditorAssetPicker({
  gameId,
  context,
  onAdd,
  addDisabled,
  onUndo,
  onSwap,
}: {
  gameId: string;
  context: ControlContext;
  onAdd(): void;
  addDisabled?: boolean;
  onUndo(): void;
  onSwap(selection: EditorAssetSelection): void;
}) {
  const widget = context.control.widget;
  const userId = useSession().data?.user.id;
  const list = useQuery({
    queryKey: ['editor-picker-allowlist', gameId, userId],
    queryFn: () =>
      api<{ assets: { id: string; asset: Asset | null }[] }>(`/games/${encodeURIComponent(gameId)}/assets/allowlist`),
  });
  if (widget.kind !== 'asset') return null;
  const current = context.value;
  if (!current || typeof current !== 'object' || !('id' in current) || typeof current.id !== 'string') return null;
  const clip = 'clip' in current && typeof current.clip === 'string' ? current.clip : undefined;
  const assets: EditorPickerAsset[] = (list.data?.assets ?? []).flatMap(({ asset }) => {
    if (!asset) return [];
    /* A rigged model's own clips play on its rig, so a slot with that rig offers them too. */
    const ownClips =
      widget.assetKind === 'animation' && !!widget.rigId && asset.kind === 'model' && asset.rigId === widget.rigId;
    if (!ownClips && (asset.kind !== widget.assetKind || (widget.rigId && asset.targetRigId !== widget.rigId)))
      return [];
    const source = catalogueMediaUrl(asset.previews.source ?? asset.previews.loop ?? asset.previews.clip);
    if (!source) return [];
    const base = {
      id: asset.id,
      title: asset.title,
      source,
      pack: asset.pack.title,
      license: asset.license,
      duration: asset.durationSeconds ?? 0,
      thumb: previewUrl(asset),
      resources: asset.sourceResources?.flatMap((entry) => {
        const url = catalogueMediaUrl(entry.url);
        return url ? [{ path: entry.path, url }] : [];
      }),
    };
    return widget.assetKind === 'animation'
      ? (asset.clips ?? []).map((entry) => ({
          ...base,
          title: entry.name,
          clip: entry.name,
          duration: entry.duration_s,
          thumb: catalogueMediaUrl(entry.thumb) ?? base.thumb,
        }))
      : [base];
  });
  if (list.isPending) return null;
  if (list.isError) return <p role="alert">Could not load assets.</p>;
  return (
    <EditorPicker
      title={context.control.label}
      kind={widget.assetKind}
      assets={assets}
      current={{ id: current.id, ...(clip ? { clip } : {}) }}
      onAdd={onAdd}
      addDisabled={addDisabled}
      onUndo={onUndo}
      onSwap={onSwap}
    />
  );
}
