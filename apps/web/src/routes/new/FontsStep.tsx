import { useMemo, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ScopeChoices } from '@ogm/contracts';

import { GlassButton, GlassInput, GlassOption, LicenceBadge } from '../../components/glass';
import { assetLicence } from '../catalogue/licence';
import {
  changeFontStyle,
  fetchFontAssets,
  filterFontGroups,
  groupFontAssets,
  selectFontGroup,
  type FontAsset,
  type FontGroup,
  type FontSelection,
} from './font-catalog';
import { useFontPreview } from './useFontPreview';
import './fonts-step.css';

type FontChoices = NonNullable<ScopeChoices['fonts']>;
type Slot = 'title' | 'gameText';
const categories = ['serif', 'sans', 'display', 'pixel', 'handwritten', 'blackletter', 'monospace'];

export function FontsStep({
  title,
  subtitle,
  background,
  value,
  onChange,
}: {
  title: string;
  subtitle: string;
  background?: string | null;
  value: FontChoices;
  onChange(value: FontChoices): void;
}) {
  const fonts = useQuery({
    queryKey: ['catalog', 'fonts'],
    queryFn: ({ signal }) => fetchFontAssets(signal),
    retry: false,
  });
  const groups = useMemo(() => groupFontAssets(fonts.data ?? []), [fonts.data]);
  const selectedFace = (selection: FontSelection | undefined) =>
    fonts.data?.find(({ id }) => id === selection?.assetId);
  const titleFamily = useFontPreview(selectedFace(value.title)?.previews.source);
  const textFamily = useFontPreview(selectedFace(value.gameText)?.previews.source);
  return (
    <div className="new-fonts">
      <div className="new-font-preview" role="img" aria-label={`${title}. ${subtitle}`}>
        {background && <img src={background} alt="" />}
        <span className="new-font-preview-shade" />
        <div className="new-font-preview-copy">
          <span className="new-font-preview-title" style={fontStyle(titleFamily)}>
            {title}
          </span>
          <span className="new-font-preview-subtitle" style={fontStyle(textFamily)}>
            {subtitle}
          </span>
        </div>
      </div>
      {fonts.isPending ? (
        <p>Loading fonts…</p>
      ) : fonts.isError ? (
        <p role="alert">
          Fonts are unavailable. <GlassButton onClick={() => void fonts.refetch()}>Retry</GlassButton>
        </p>
      ) : groups.length === 0 ? (
        <p>No usable fonts are available.</p>
      ) : (
        <div className="new-font-sections">
          {(['title', 'gameText'] as const).map((slot) => (
            <FontSection
              key={slot}
              slot={slot}
              sample={slot === 'title' ? title : subtitle}
              groups={groups}
              value={value[slot]}
              onChange={(choice) => onChange({ ...value, [slot]: choice })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FontSection({
  slot,
  sample,
  groups,
  value,
  onChange,
}: {
  slot: Slot;
  sample: string;
  groups: FontGroup[];
  value?: FontSelection;
  onChange(value: FontSelection): void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>();
  const label = slot === 'title' ? 'Title' : 'Game text';
  const group = groups.find(({ faces }) => faces.some(({ id }) => id === value?.assetId));
  const setStyle = (patch: Partial<Pick<FontSelection, 'bold' | 'italic'>>) => {
    if (!group || !value) return;
    const next = changeFontStyle(group, value, patch);
    if (next) onChange(next);
  };
  const filtered = filterFontGroups(groups, query, category);
  return (
    <section className="new-font-section" aria-label={`${label} font`}>
      <div className="new-font-label">
        {label}
        <span className="new-font-styles" role="group" aria-label={`${label} font style`}>
          <GlassButton
            aria-label={`Bold ${label}`}
            aria-pressed={value?.bold ?? false}
            disabled={!group || !value || !changeFontStyle(group, value, { bold: !value.bold })}
            onClick={() => setStyle({ bold: !value?.bold })}
          >
            <b>B</b>
          </GlassButton>
          {slot === 'gameText' && (
            <GlassButton
              aria-label={`Italic ${label}`}
              aria-pressed={value?.italic ?? false}
              disabled={!group || !value || !changeFontStyle(group, value, { italic: !value.italic })}
              onClick={() => setStyle({ italic: !value?.italic })}
            >
              <i>I</i>
            </GlassButton>
          )}
        </span>
      </div>
      <GlassInput
        className="new-font-search"
        aria-label={`Search ${label.toLowerCase()} fonts`}
        placeholder="Search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="new-font-categories" role="group" aria-label={`Filter ${label.toLowerCase()} fonts`}>
        {categories.map((item) => (
          <GlassButton
            key={item}
            aria-pressed={category === item}
            onClick={() => setCategory(category === item ? undefined : item)}
          >
            {item}
          </GlassButton>
        ))}
      </div>
      {filtered.length ? (
        <div className="new-font-grid">
          {filtered.map((item) => (
            <FontTile
              key={item.key}
              group={item}
              sample={sample}
              selected={group?.key === item.key}
              onSelect={() => {
                const choice = selectFontGroup(item);
                if (choice) onChange(choice);
              }}
            />
          ))}
        </div>
      ) : (
        <p>No fonts match this search.</p>
      )}
    </section>
  );
}

function FontTile({
  group,
  sample,
  selected,
  onSelect,
}: {
  group: FontGroup;
  sample: string;
  selected: boolean;
  onSelect(): void;
}) {
  const choice = selectFontGroup(group);
  const face: FontAsset | undefined = group.faces.find(({ id }) => id === choice?.assetId);
  const family = useFontPreview(face?.previews.source);
  return (
    <div className="new-font-tile">
      <GlassOption
        accent="create"
        material="catalogue"
        label={group.family}
        icon={<span style={fontStyle(family)}>{sample}</span>}
        selected={selected}
        onClick={onSelect}
      />
      {face && <LicenceBadge kind={assetLicence(face)} />}
      <small>{group.categories[0] ?? group.pack.title}</small>
    </div>
  );
}

function fontStyle(family: string | undefined): CSSProperties | undefined {
  return family
    ? { fontFamily: `"${family}"`, fontWeight: 'normal', fontStyle: 'normal', fontSynthesis: 'none' }
    : undefined;
}
