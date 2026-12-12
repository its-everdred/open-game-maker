import { useEffect, useState } from 'react';

import { CatalogueIcon, CatalogueSearch, GlassButton } from '../../components/glass';
import { activateGlassOnEnter } from '../../components/glass/activation';
import { AudioPacks, type AudioCrumb } from '../catalogue/AudioPacks';
import type { AdjustSelection } from './adjust-selection';
import { genreLabel, soundQuery, type SoundType } from '../catalogue/sound-catalog';
import './sound-step.css';

const soundKinds = [
  { kind: 'music', label: 'Music' },
  { kind: 'sfx', label: 'SFX' },
] as const;

export function SoundStep({
  selection,
  onChange,
  onNote,
}: {
  selection: AdjustSelection;
  onChange(selection: AdjustSelection, packsById?: ReadonlyMap<string, string>): void;
  onNote?(tracks: readonly { id: string; title: string }[], note: string): boolean;
}) {
  const [search, setSearch] = useState('');
  const [words, setWords] = useState('');
  useEffect(() => {
    const debounce = setTimeout(() => setWords(search), 250);
    return () => clearTimeout(debounce);
  }, [search]);
  const [kind, setKind] = useState<SoundType>('music');
  const [category, setCategory] = useState('');
  const [album, setAlbum] = useState<{ id: string; title: string }>();
  const label = soundKinds.find((item) => item.kind === kind)?.label;
  const open = (next: SoundType) => {
    setKind(next);
    setCategory('');
    setAlbum(undefined);
  };
  const setGenre = (value: string) => {
    setCategory(value);
    setAlbum(undefined);
  };
  const breadcrumbs: AudioCrumb[] = [
    { label: 'Sounds', icon: 'grid', onClick: kind === 'all' ? undefined : () => open('all') },
    ...(label ? [{ label, onClick: category || album ? () => setGenre('') : undefined }] : []),
    ...(category ? [{ label: genreLabel(category), onClick: album ? () => setAlbum(undefined) : undefined }] : []),
    ...(album ? [{ label: album.title }] : []),
  ];
  const query = soundQuery(kind, category, words);
  return (
    <div className="new-sound">
      <CatalogueSearch
        searchLabel="Search music and sound effects"
        dictateLabel="Dictate"
        value={search}
        onChange={setSearch}
      />
      <AudioPacks
        query={query}
        breadcrumbs={breadcrumbs}
        category={
          kind === 'all'
            ? undefined
            : {
                name: kind === 'music' ? 'Genre' : 'Type',
                query: soundQuery(kind, '', words),
                onSelect: setGenre,
              }
        }
        albumId={album?.id}
        onOpenAlbum={(id, title) => setAlbum({ id, title })}
        categories={
          kind === 'all' && !words.trim() ? (
            <div className="new-sound-kinds">
              {soundKinds.map(({ kind, label }) => (
                <GlassButton key={kind} shape="card" onClick={() => open(kind)} onKeyDown={activateGlassOnEnter}>
                  <CatalogueIcon name={kind} size={26} />
                  {label}
                </GlassButton>
              ))}
            </div>
          ) : undefined
        }
        review={{
          choices: selection.asset,
          onRate(assets, value) {
            const choices = Object.assign(Object.create(null) as AdjustSelection['asset'], selection.asset);
            const packsById = new Map<string, string>();
            const clear = assets.every(({ id }) => choices[id] === value);
            for (const { id, pack } of assets) {
              if (clear) delete choices[id];
              else choices[id] = value;
              packsById.set(id, pack.id);
            }
            onChange({ ...selection, asset: choices }, packsById);
          },
        }}
        onNote={onNote}
      />
    </div>
  );
}
