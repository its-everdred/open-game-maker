import type { FormEvent, HTMLAttributes } from 'react';

import { CatalogueIcon } from './CatalogueIcon';
import { GlassButton, GlassInput, GlassOrb, GlassPane } from './Glass';
import './logo.css';

type Artwork = {
  background?: string | null;
  logo?: string;
};

export function GlassLogoPreview({
  background,
  logo,
  title,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & Artwork & { title: string }) {
  return (
    <GlassPane {...props} className={['ogm-logo-preview', className].filter(Boolean).join(' ')}>
      {background && <img className="ogm-logo-backdrop" src={background} alt="" />}
      <span className="ogm-logo-shade" aria-hidden="true" />
      {logo && <img className="ogm-logo-artwork" src={logo} alt={`${title} logo`} />}
    </GlassPane>
  );
}

export function GlassLogoOption({
  background,
  logo,
  label,
  selected,
  aiGenerated,
  onSelect,
}: Artwork & { label: string; selected: boolean; aiGenerated: boolean; onSelect(): void }) {
  return (
    <GlassButton
      className="ogm-logo-option"
      shape="card"
      aria-label={label}
      aria-pressed={selected}
      aria-description={aiGenerated ? 'AI-generated' : undefined}
      onClick={onSelect}
    >
      {background && <img className="ogm-logo-backdrop" src={background} alt="" />}
      {logo && <img className="ogm-logo-artwork" src={logo} alt="" />}
      {aiGenerated && (
        <span className="ogm-logo-ai" aria-hidden="true">
          <CatalogueIcon name="sparkle" size={14} />
        </span>
      )}
      {selected && (
        <span className="ogm-logo-check" aria-hidden="true">
          <CatalogueIcon name="check" size={14} />
        </span>
      )}
    </GlassButton>
  );
}

export function GlassLogoTitle({
  value,
  onChange,
  onRefresh,
  refreshDisabled,
  className,
  ...props
}: Omit<HTMLAttributes<HTMLFormElement>, 'onChange'> & {
  value: string;
  onChange(value: string): void;
  onRefresh(): void;
  refreshDisabled?: boolean;
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!refreshDisabled) onRefresh();
  };
  return (
    <form {...props} className={['ogm-logo-title', className].filter(Boolean).join(' ')} onSubmit={submit}>
      <GlassInput
        aria-label="Game title"
        value={value}
        maxLength={120}
        onChange={(event) => onChange(event.target.value)}
      />
      <GlassOrb type="submit" size="sm" aria-label="New logo options" disabled={refreshDisabled}>
        <CatalogueIcon name="refresh" size={20} />
      </GlassOrb>
    </form>
  );
}
