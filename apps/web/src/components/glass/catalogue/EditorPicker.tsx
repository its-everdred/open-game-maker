import { useEffect, useState } from 'react';
import { GlassButton, GlassPane } from '../Glass';
import { AnimationPreview } from './AnimationPreview';
import { AudioPreview } from './AudioPreview';
import { PreviewIcon } from './PreviewIcon';
import './editor-picker.css';

export type EditorPickerAsset = {
  id: string;
  title: string;
  source: string;
  pack: string;
  license: string;
  duration: number;
  thumb?: string;
  clip?: string;
  resources?: readonly { path: string; url: string }[];
};
export type EditorAssetSelection = { id: string; clip?: string };
const sameSelection = (a: EditorAssetSelection, b: EditorAssetSelection) => a.id === b.id && a.clip === b.clip;

/** A game supplies its compatible allowlisted assets and persists the chosen ID through its editor. */
export function EditorPicker({
  title,
  kind,
  assets,
  current,
  onAdd,
  onUndo,
  onSwap,
  rigSource,
  mannequin,
}: {
  title: string;
  kind: 'animation' | 'music' | 'sfx';
  assets: readonly EditorPickerAsset[];
  current: EditorAssetSelection;
  onAdd(): void;
  onUndo(): void;
  onSwap(selection: EditorAssetSelection): void;
  rigSource?: string;
  mannequin?: boolean;
}) {
  const [selectedId, setSelectedId] = useState<EditorAssetSelection>(current);
  useEffect(() => setSelectedId({ id: current.id, clip: current.clip }), [current.id, current.clip]);
  const currentAsset = assets.find((asset) => sameSelection(asset, current));
  const selected = assets.find((asset) => sameSelection(asset, selectedId)) ?? currentAsset;
  const clips = assets
    .filter((asset) => asset.clip)
    .toSorted((a, b) => Number(sameSelection(b, current)) - Number(sameSelection(a, current)));
  const track = (asset: EditorPickerAsset) => ({
    url: asset.source,
    title: asset.title,
    pack: asset.pack,
    license: asset.license,
    duration: asset.duration,
  });
  const tracks: [] | [ReturnType<typeof track>] | [ReturnType<typeof track>, ReturnType<typeof track>] = currentAsset
    ? selected && !sameSelection(selected, current)
      ? [track(currentAsset), track(selected)]
      : [track(currentAsset)]
    : selected
      ? [track(selected)]
      : [];

  return (
    <GlassPane strong className="ogm-editor-picker" aria-label={title}>
      <header className="ogm-editor-picker-header">
        <h2>{title}</h2>
        <GlassButton aria-label="Add from the catalogue" onClick={onAdd}>
          <PreviewIcon name="add" />
        </GlassButton>
      </header>
      {kind === 'animation' && clips.length > 0 ? (
        <AnimationPreview
          key={`${current.id}:${current.clip ?? ''}`}
          source={clips[0]!.source}
          defaultRigSource={rigSource}
          mannequin={mannequin}
          clips={clips.map((asset) => ({
            name: asset.clip!,
            duration_s: asset.duration,
            thumb: asset.thumb,
            source: asset.source,
            resources: asset.resources,
          }))}
          onClipSelect={(index) => setSelectedId({ id: clips[index]!.id, clip: clips[index]!.clip })}
        />
      ) : kind !== 'animation' ? (
        <AudioPreview
          tracks={tracks}
          candidates={assets.map(track)}
          onChoose={(candidate) => {
            const asset = assets.find((item) => item.source === candidate.url);
            if (asset) setSelectedId({ id: asset.id, clip: asset.clip });
          }}
        />
      ) : null}
      <footer className="ogm-editor-picker-actions">
        <GlassButton aria-label="Undo" onClick={onUndo}>
          <PreviewIcon name="undo" />
        </GlassButton>
        <GlassButton
          tone="info"
          aria-label={selected ? `Swap to ${selected.title}` : 'Swap'}
          disabled={!selected || sameSelection(selected, current)}
          onClick={() => selected && onSwap({ id: selected.id, ...(selected.clip ? { clip: selected.clip } : {}) })}
        >
          <PreviewIcon name="check" />
        </GlassButton>
      </footer>
    </GlassPane>
  );
}
