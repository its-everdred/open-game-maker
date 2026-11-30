import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AiBadge, withAiGeneratedLabel } from '../AiBadge';
import { CatalogueIcon } from './CatalogueIcon';
import './catalogue.css';

export type LicenceKind = 'CC0' | 'Credit' | 'In-game' | 'NoAI' | 'Reference' | 'Restricted';

const descriptions: Record<LicenceKind, string> = {
  CC0: 'CC0, free to use',
  Credit: 'Credit the author',
  'In-game': 'Allowed in games',
  NoAI: 'No AI reference or vision input',
  Reference: 'Reference only, not in the game',
  Restricted: 'Not available for use in games',
};

export function LicenceBadge({ kind }: { kind: LicenceKind }) {
  return (
    <span className="catalogue-licence" aria-label={descriptions[kind]}>
      {kind !== 'CC0' && <CatalogueIcon name={kind} size={12} />}
      {kind}
    </span>
  );
}

export function UsedInBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="catalogue-used" aria-label={`Used in ${count} ${count === 1 ? 'game' : 'games'}`}>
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
  selected?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...button}
      className={`catalogue-tile${selected ? ' is-selected' : ''}`}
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
        {usedInCount !== undefined && <UsedInBadge count={usedInCount} />}
      </span>
      <span className="catalogue-name">{title}</span>
      <span className="catalogue-pack">{pack}</span>
    </button>
  );
}

export function CatalogueChip({
  children,
  selected,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" {...props} className="catalogue-chip" aria-pressed={selected}>
      {children}
    </button>
  );
}
