import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PACK_USE_TAGS } from '@ogm/contracts/browser';
import {
  CatalogueChip,
  CatalogueIcon,
  GlassAdjustTile,
  GlassButton,
  GlassWantButtons,
  type LicenceKind,
} from '../../components/glass';
import { cataloguePacks, type Asset } from '../catalogue/api';
import { assetLicence } from '../catalogue/licence';
import { AdjustAssetGrid } from './AdjustAssetGrid';
import type { StyleChoice } from './catalog';
import { fetchAdjustMatches, fetchAdjustUsage } from './adjust-catalog';
import { toggleAdjustChoice, type AdjustChoice, type AdjustLevel, type AdjustSelection } from './adjust-selection';
import './adjust-step.css';

const kinds = [
  ['sprite', 'Sprites'],
  ['model', 'Models'],
  ['animation', 'Animations'],
  ['map', 'Maps'],
  ['effect', 'Effects'],
  ['music', 'Music'],
  ['sfx', 'SFX'],
  ['voice', 'Voices'],
  ['ui-kit', 'UI'],
] as const;

export type AdjustView = {
  kind: string;
  styleOnly: boolean;
  worldOnly: boolean;
  vibeOnly: boolean;
  /** Use tags the creator turned on; unset follows the genre's suggested tags. */
  tags?: string[];
};
export const initialAdjustView = (): AdjustView => ({
  kind: 'sprite',
  styleOnly: true,
  worldOnly: true,
  vibeOnly: true,
});

export function AdjustStep({
  styles,
  selectedStyleId,
  allowAiGenerated,
  selection,
  onChange,
  onPreview,
  onAssetProvenance,
  location,
  onLocationChange,
  worlds = [],
  vibes = [],
  view: controlledView,
  onViewChange,
  suggestedTags = [],
}: {
  styles: StyleChoice[];
  selectedStyleId?: string;
  allowAiGenerated: boolean;
  selection: AdjustSelection;
  onChange(value: AdjustSelection): void;
  onPreview(asset: Asset): void;
  onAssetProvenance?(asset: Asset): void;
  location: { setId?: string; packId?: string };
  onLocationChange(value: { setId?: string; packId?: string }): void;
  worlds?: string[];
  vibes?: string[];
  view?: AdjustView;
  onViewChange?(view: AdjustView): void;
  /** Use tags the picked genres suggest (`suggestedTagsFor`): their filter starts on. */
  suggestedTags?: readonly string[];
}) {
  const [localView, setLocalView] = useState(initialAdjustView);
  const view = controlledView ?? localView;
  const updateView = (patch: Partial<AdjustView>) => (onViewChange ?? setLocalView)({ ...view, ...patch });
  const { kind, styleOnly, worldOnly, vibeOnly } = view;
  // Only tags some offered pack carries get a chip; a tag filter keeps packs that carry it, in any style.
  const offeredTags = PACK_USE_TAGS.filter(({ id }) =>
    styles.some((style) => style.packs.some((pack) => pack.tags?.includes(id))),
  );
  const activeTags = (view.tags ?? [...suggestedTags]).filter((tag) => offeredTags.some(({ id }) => id === tag));
  const activeWorlds = worldOnly ? worlds : [];
  const activeVibes = vibeOnly ? vibes : [];
  const matches = useQuery({
    queryKey: ['adjust-matches', kind, activeWorlds, activeVibes, allowAiGenerated],
    queryFn: ({ signal }) => fetchAdjustMatches(kind, activeWorlds, activeVibes, allowAiGenerated, signal),
    retry: false,
    staleTime: 60_000,
  });
  const packData = useQuery({
    queryKey: ['catalogue-packs'],
    queryFn: ({ signal }) => cataloguePacks(signal),
    retry: false,
  });
  const licences = new Map(
    (packData.data?.packs ?? []).flatMap((pack) =>
      pack.license && pack.rights
        ? [[pack.id, assetLicence({ license: pack.license, rights: pack.rights })] as const]
        : [],
    ),
  );
  const assetCounts = new Map(
    (packData.data?.packs ?? []).flatMap(({ id, counts }) =>
      counts ? [[id, Object.values(counts).reduce((total, count) => total + count, 0)] as const] : [],
    ),
  );
  const groupLicence = (ids: string[]): LicenceKind | undefined => {
    const values = ids.map((id) => licences.get(id));
    return values.length && values.every((value) => value && value === values[0]) ? values[0] : undefined;
  };
  const { setId, packId } = location;
  const selectedStyle = styles.find((style) => style.id === selectedStyleId);
  const baseStyles =
    selectedStyle && styleOnly ? styles.filter((style) => style.familyId === selectedStyle.familyId) : styles;
  const matchedPacks = new Set(matches.data ?? []);
  const visibleStyles = baseStyles
    .map((style) => ({
      ...style,
      packs: style.packs.filter(
        (pack) => matchedPacks.has(pack.id) && activeTags.every((tag) => pack.tags?.includes(tag)),
      ),
    }))
    .filter((style) => style.packs.length > 0);
  const currentSet = visibleStyles.find((style) => style.id === setId);
  const choose = (level: AdjustLevel, id: string, choice: AdjustChoice) =>
    onChange(toggleAdjustChoice(selection, level, id, choice));
  return (
    <section
      className="adjust-step"
      aria-label="Adjust assets"
      data-browse={packId && currentSet ? 'assets' : 'groups'}
    >
      {currentSet && !packId && (
        <div className="adjust-set-choice">
          <GlassWantButtons
            label={currentSet.label}
            value={selection.set[currentSet.id]}
            onChange={(choice) => choose('set', currentSet.id, choice)}
          />
        </div>
      )}
      {(selectedStyle || worlds.length > 0 || vibes.length > 0 || offeredTags.length > 0) && (
        <div className="adjust-filters">
          {selectedStyle && (
            <CatalogueChip
              aria-label={`Look: ${selectedStyle.label}`}
              selected={styleOnly}
              onClick={() => {
                updateView({ styleOnly: !styleOnly });
                onLocationChange({});
              }}
            >
              {selectedStyle.label}
            </CatalogueChip>
          )}
          {worlds.length > 0 && (
            <CatalogueChip
              aria-label={`World: ${worlds.join(', ')}`}
              selected={worldOnly}
              onClick={() => {
                updateView({ worldOnly: !worldOnly });
                onLocationChange({});
              }}
            >
              {worlds.join(', ')}
            </CatalogueChip>
          )}
          {vibes.length > 0 && (
            <CatalogueChip
              aria-label={`Vibe: ${vibes.join(', ')}`}
              selected={vibeOnly}
              onClick={() => {
                updateView({ vibeOnly: !vibeOnly });
                onLocationChange({});
              }}
            >
              {vibes.join(', ')}
            </CatalogueChip>
          )}
          {offeredTags.map(({ id, label }) => (
            <CatalogueChip
              key={id}
              selected={activeTags.includes(id)}
              onClick={() => {
                updateView({
                  tags: activeTags.includes(id) ? activeTags.filter((tag) => tag !== id) : [...activeTags, id],
                });
                onLocationChange({});
              }}
            >
              {label}
            </CatalogueChip>
          ))}
        </div>
      )}
      <div className="adjust-kinds" role="group" aria-label="Asset type">
        {kinds.map(([value, label]) => (
          <CatalogueChip
            key={value}
            selected={kind === value}
            onClick={() => {
              updateView({ kind: value });
              onLocationChange({});
            }}
          >
            <CatalogueIcon name={value} />
            {label}
          </CatalogueChip>
        ))}
      </div>
      {matches.isPending ? (
        <p>Loading assets…</p>
      ) : matches.isError ? (
        <p role="alert">
          Assets are unavailable. <GlassButton onClick={() => void matches.refetch()}>Retry</GlassButton>
        </p>
      ) : packId && currentSet ? (
        <AdjustAssetGrid
          filters={{ kind, style: currentSet.familyId, pack: packId, allowAiGenerated }}
          choices={selection.asset}
          onChoice={(id, choice, asset) => {
            onAssetProvenance?.(asset);
            choose('asset', id, choice);
          }}
          onPreview={onPreview}
        />
      ) : currentSet ? (
        <div className="adjust-groups">
          {currentSet.packs.length === 0 && <p>No packs are available.</p>}
          {currentSet.packs.map((pack) => {
            const assetCount = assetCounts.get(pack.id);
            return (
              <Group
                key={pack.id}
                title={pack.name}
                image={pack.thumbnailUrl}
                packIds={[pack.id]}
                drillCount={assetCount === undefined ? undefined : { count: assetCount, unit: 'asset' }}
                allowAiGenerated={allowAiGenerated}
                licence={groupLicence([pack.id])}
                choice={selection.pack[pack.id]}
                onOpen={() => onLocationChange({ setId, packId: pack.id })}
                onChoice={(choice) => choose('pack', pack.id, choice)}
              />
            );
          })}
        </div>
      ) : (
        <div className="adjust-groups">
          {visibleStyles.length === 0 && <p>No asset sets are available.</p>}
          {visibleStyles.map((style) => (
            <Group
              key={style.id}
              title={style.label}
              image={style.packs.find((pack) => pack.thumbnailUrl)?.thumbnailUrl}
              packIds={(styles.find((item) => item.id === style.id)?.packs ?? style.packs).map((pack) => pack.id)}
              drillCount={{ count: style.packs.length, unit: 'pack' }}
              allowAiGenerated={allowAiGenerated}
              licence={groupLicence(
                (styles.find((item) => item.id === style.id)?.packs ?? style.packs).map((pack) => pack.id),
              )}
              choice={selection.set[style.id]}
              onOpen={() => onLocationChange({ setId: style.id })}
              onChoice={(choice) => choose('set', style.id, choice)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function Group({
  title,
  image,
  choice,
  onOpen,
  onChoice,
  packIds,
  allowAiGenerated,
  licence,
  drillCount,
}: {
  title: string;
  image?: string | null;
  choice?: AdjustChoice;
  onOpen(): void;
  onChoice(choice: AdjustChoice): void;
  packIds: string[];
  allowAiGenerated: boolean;
  licence?: LicenceKind;
  drillCount?: { count: number; unit: 'pack' | 'asset' };
}) {
  const usage = useQuery({
    queryKey: ['adjust-usage', [...packIds].sort(), allowAiGenerated],
    queryFn: ({ signal }) => fetchAdjustUsage(packIds, allowAiGenerated, signal),
    enabled: packIds.length > 0,
    retry: false,
    staleTime: 60_000,
  });
  const assetCount = drillCount?.unit === 'asset' ? drillCount.count : undefined;
  return (
    <GlassAdjustTile
      title={title}
      image={image}
      licence={licence}
      aria-label={title}
      drillCount={drillCount}
      pack={assetCount === undefined ? undefined : `${assetCount} ${assetCount === 1 ? 'asset' : 'assets'}`}
      usedInCount={usage.data}
      value={choice}
      onOpen={onOpen}
      onChange={onChoice}
    />
  );
}
