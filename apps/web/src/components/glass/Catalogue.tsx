import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AiBadge, withAiGeneratedLabel } from '../AiBadge';
import { CatalogueIcon } from './CatalogueIcon';
import './catalogue.css';

export type LicenceKind = 'CC0' | 'OFL' | 'Credit' | 'In-game' | 'NoAI' | 'Reference' | 'Restricted';

const descriptions: Record<LicenceKind, string> = {
  CC0: 'CC0, free to use',
  OFL: 'SIL Open Font License, free to use',
  Credit: 'Credit the author',
  'In-game': 'Allowed in games',
  NoAI: 'No AI reference or vision input',
  Reference: 'Reference only, not in the game',
  Restricted: 'Not available for use in games',
};

export function LicenceBadge({ kind }: { kind: LicenceKind }) {
  return (
    <span className="catalogue-licence" aria-label={descriptions[kind]}>
      {kind !== 'CC0' && kind !== 'OFL' && <CatalogueIcon name={kind} size={12} />}
      {kind}
    </span>
  );
}

export function UsedInBadge({ count, unit = 'game' }: { count: number; unit?: 'game' | 'place' }) {
  if (count <= 0) return null;
  return (
    <span
      className={`catalogue-used${unit === 'place' ? ' is-place' : ''}`}
      aria-label={`Used in ${count} ${unit}${count === 1 ? '' : 's'}`}
    >
      {unit === 'place' && <CatalogueIcon name="layers" size={12} />}
      {count}
    </span>
  );
}

export function AssetTile({
  title,
  pack,
  image,
  kind,
  licence,
  aiGenerated,
  usedInCount,
  usedInUnit,
  selectionMarker,
  selected,
  ...button
}: {
  title: string;
  pack: string;
  image?: string;
  kind?: string | null;
  licence: LicenceKind;
  aiGenerated?: boolean;
  usedInCount?: number;
  usedInUnit?: 'game' | 'place';
  selectionMarker?: 'allowed' | 'selected' | 'empty';
  selected?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...button}
      className={`catalogue-tile${selected ? ' is-selected' : ''}`}
      data-kind={kind ?? undefined}
      aria-pressed={selected}
      aria-label={withAiGeneratedLabel(`${title}, ${pack}`, aiGenerated)}
    >
      <span className="catalogue-image">
        {image ? (
          <img src={image} alt="" loading="lazy" />
        ) : (
          kind && (
            <span className="catalogue-image-fallback">
              <CatalogueIcon name={kind} size={40} />
            </span>
          )
        )}
        <LicenceBadge kind={licence} />
        {aiGenerated && <AiBadge />}
        {usedInCount !== undefined && <UsedInBadge count={usedInCount} unit={usedInUnit} />}
        {selectionMarker && (
          <span
            className={`catalogue-selection is-${selectionMarker}`}
            aria-label={
              selectionMarker === 'allowed'
                ? 'Already allowed'
                : selectionMarker === 'selected'
                  ? 'Selected'
                  : undefined
            }
          >
            {selectionMarker !== 'empty' && <CatalogueIcon name="check" size={16} />}
          </span>
        )}
      </span>
      <span className="catalogue-name">{title}</span>
      <span className="catalogue-pack">{pack}</span>
    </button>
  );
}

export function CatalogueChip({
  children,
  selected,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      {...props}
      className={`catalogue-chip${className ? ` ${className}` : ''}`}
      aria-pressed={selected}
    >
      {children}
    </button>
  );
}
