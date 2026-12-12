import { useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PACK_USE_TAGS } from '@ogm/contracts/browser';
import {
  CatalogueChip,
  CatalogueIcon,
  GlassAdjustPackRow,
  GlassAdjustTile,
  GlassButton,
  GlassDrillTally,
  GlassPane,
  GlassWantButtons,
  LicenceBadge,
  UsedInBadge,
  type LicenceKind,
} from '../../components/glass';
import { cataloguePacks, type Asset } from '../catalogue/api';
import { assetLicence } from '../catalogue/licence';
import { AdjustAssetGrid } from './AdjustAssetGrid';
import type { StyleChoice } from './catalog';
import { fetchAdjustMatches, fetchAdjustUsage } from './adjust-catalog';
import {
  countAdjustChoices,
  toggleAdjustChoice,
  type AdjustChoice,
  type AdjustLevel,
  type AdjustSelection,
} from './adjust-selection';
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

const desktopQuery = '(min-width: 1024px) and (min-height: 541px)';
function desktopSnapshot() {
  return window.matchMedia?.(desktopQuery).matches ?? false;
}
function subscribeToDesktop(callback: () => void) {
  const query = window.matchMedia?.(desktopQuery);
  query?.addEventListener('change', callback);
  return () => query?.removeEventListener('change', callback);
}

type AdjustAnswer = { label: string; value: string; onEdit(): void };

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
  answers = [],
  showTally = true,
  showSetActions = true,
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
  answers?: readonly AdjustAnswer[];
  showTally?: boolean;
  showSetActions?: boolean;
}) {
  const [localView, setLocalView] = useState(initialAdjustView);
  const desktop = useSyncExternalStore(subscribeToDesktop, desktopSnapshot, () => false);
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
  const vendors = new Map((packData.data?.packs ?? []).map(({ id, vendor }) => [id, vendor]));
  const groupLicence = (ids: readonly string[]): LicenceKind | undefined => {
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
  const currentSet = baseStyles.find((style) => style.id === setId);
  const currentPacks = visibleStyles.find((style) => style.id === setId)?.packs ?? [];
  const showAssets = Boolean(packId && currentSet);
  const count = countAdjustChoices(selection);
  const choose = (level: AdjustLevel, id: string, choice: AdjustChoice) =>
    onChange(toggleAdjustChoice(selection, level, id, choice));
  const renderPack = (pack: (typeof currentPacks)[number]) => {
    const assetCount = assetCounts.get(pack.id);
    return (
      <Group
        key={pack.id}
        title={pack.name}
        image={pack.thumbnailUrl}
        kind={kind}
        packIds={[pack.id]}
        detail={assetCount === undefined ? undefined : `${assetCount} ${assetCount === 1 ? 'asset' : 'assets'}`}
        drillCount={assetCount === undefined ? undefined : { count: assetCount, unit: 'asset' }}
        allowAiGenerated={allowAiGenerated}
        licence={groupLicence([pack.id])}
        choice={selection.pack[pack.id]}
        row={desktop}
        onOpen={() => onLocationChange({ setId, packId: pack.id })}
        onChoice={(choice) => choose('pack', pack.id, choice)}
      />
    );
  };
  const sets = visibleStyles.map((style) => {
    const packIds = (styles.find((item) => item.id === style.id)?.packs ?? style.packs).map((pack) => pack.id);
    return (
      <Group
        key={style.id}
        title={style.label}
        image={style.packs.find((pack) => pack.thumbnailUrl)?.thumbnailUrl}
        packIds={packIds}
        detail={[...new Set(packIds.map((id) => vendors.get(id)).filter(Boolean))].join(', ')}
        drillCount={{ count: packIds.length, unit: 'pack' }}
        allowAiGenerated={allowAiGenerated}
        licence={groupLicence(packIds)}
        choice={selection.set[style.id]}
        selected={style.id === setId}
        onOpen={() => onLocationChange({ setId: style.id })}
        onChoice={(choice) => choose('set', style.id, choice)}
      />
    );
  });
  const showAnswers = desktop && answers.length > 0 && !showAssets;
  return (
    <section
      className="adjust-step"
      aria-label="Adjust assets"
      data-browse={showAssets ? 'assets' : currentSet ? 'packs' : 'sets'}
    >
      {currentSet && !showAssets && !desktop && showSetActions && (
        <div className="adjust-set-choice">
          <GlassWantButtons
            label={currentSet.label}
            value={selection.set[currentSet.id]}
            onChange={(choice) => choose('set', currentSet.id, choice)}
          />
        </div>
      )}
      <div
        className="adjust-layout"
        data-answers={showAnswers}
        data-detail={desktop && Boolean(currentSet) && !showAssets}
      >
        {showAnswers && (
          <GlassPane className="adjust-answers" role="region" aria-label="Your answers">
            {answers.map(({ label, value, onEdit }) => (
              <GlassButton key={label} tone="ghost" embedded onClick={onEdit} className="adjust-answer">
                <span className="adjust-answer-copy">
                  <span>{label}</span>
                  <strong>{value}</strong>
                </span>
                <CatalogueIcon name="chevronDown" size={14} />
              </GlassButton>
            ))}
          </GlassPane>
        )}
        <div className="adjust-browser">
          {(!currentSet || showAssets) &&
            (selectedStyle || worlds.length > 0 || vibes.length > 0 || offeredTags.length > 0) && (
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
                    {selectedStyle.familyLabel ?? selectedStyle.label}
                    {styleOnly && <CatalogueIcon name="chevronDown" size={12} />}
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
                    {worldOnly && <CatalogueIcon name="chevronDown" size={12} />}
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
                    {vibeOnly && <CatalogueIcon name="chevronDown" size={12} />}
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
                  onLocationChange(currentSet ? { setId: currentSet.id } : {});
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
          ) : currentSet && !desktop ? (
            <div className="adjust-groups">
              {currentPacks.length === 0 && <p>No packs are available.</p>}
              {currentPacks.map(renderPack)}
            </div>
          ) : (
            <div className="adjust-groups">
              {visibleStyles.length === 0 && <p>No asset sets are available.</p>}
              {sets}
            </div>
          )}
        </div>
        {desktop && currentSet && !showAssets && (
          <GlassPane className="adjust-desktop-detail" role="region" aria-label={currentSet.label}>
            <SetPreview
              set={currentSet}
              licence={groupLicence(currentSet.packs.map(({ id }) => id))}
              allowAiGenerated={allowAiGenerated}
            />
            <div className="adjust-desktop-title">
              <h2>{currentSet.label}</h2>
              <GlassWantButtons
                label={currentSet.label}
                value={selection.set[currentSet.id]}
                onChange={(choice) => choose('set', currentSet.id, choice)}
              />
            </div>
            {matches.isSuccess && (
              <div className="adjust-desktop-packs">
                {currentPacks.length === 0 && <p>No packs are available.</p>}
                {currentPacks.map(renderPack)}
              </div>
            )}
          </GlassPane>
        )}
      </div>
      {showTally && <GlassDrillTally wanted={count.want} unwanted={count.avoid} />}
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
  kind,
  detail,
  drillCount,
  selected,
  row,
}: {
  title: string;
  image?: string | null;
  choice?: AdjustChoice;
  onOpen(): void;
  onChoice(choice: AdjustChoice): void;
  packIds: string[];
  allowAiGenerated: boolean;
  licence?: LicenceKind;
  kind?: string;
  detail?: string;
  drillCount: { count: number; unit: 'pack' | 'asset' } | undefined;
  selected?: boolean;
  row?: boolean;
}) {
  const usedInCount = useAdjustUsage(packIds, allowAiGenerated);
  if (row) {
    return (
      <GlassAdjustPackRow
        title={title}
        image={image}
        detail={detail}
        usedInCount={usedInCount}
        value={choice}
        onOpen={onOpen}
        onChange={onChoice}
      />
    );
  }
  return (
    <GlassAdjustTile
      title={title}
      image={image}
      licence={licence}
      kind={kind}
      pack={detail}
      drillCount={drillCount}
      selected={selected}
      openLabel={`Open ${title}`}
      usedInCount={usedInCount}
      value={choice}
      onOpen={onOpen}
      onChange={onChoice}
    />
  );
}

function SetPreview({
  set,
  licence,
  allowAiGenerated,
}: {
  set: StyleChoice;
  licence?: LicenceKind;
  allowAiGenerated: boolean;
}) {
  const usage = useAdjustUsage(
    set.packs.map(({ id }) => id),
    allowAiGenerated,
  );
  const image = set.packs.find((pack) => pack.thumbnailUrl)?.thumbnailUrl;
  return (
    <div className="adjust-desktop-stage">
      {image && <img src={image} alt={set.label} />}
      {licence && <LicenceBadge kind={licence} />}
      {usage !== undefined && <UsedInBadge count={usage} />}
    </div>
  );
}

function useAdjustUsage(packIds: readonly string[], allowAiGenerated: boolean) {
  const usage = useQuery({
    queryKey: ['adjust-usage', [...packIds].sort(), allowAiGenerated],
    queryFn: ({ signal }) => fetchAdjustUsage(packIds, allowAiGenerated, signal),
    enabled: packIds.length > 0,
    retry: false,
    staleTime: 60_000,
  });
  return usage.data;
}
