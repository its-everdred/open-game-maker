import { useId, useState, type ReactNode, type Ref } from 'react';
import { Icon } from '../Icon';
import { GlassButton, GlassInput, GlassOrb, GlassPane } from './Glass';
import './glass-editor.css';

export function GlassEditorPanel({
  title,
  children,
  footer,
  headerActions,
  layout,
  showCollapse = true,
  sideControls,
  className,
  ref,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  headerActions?: ReactNode;
  layout?: 'map' | 'arena' | 'visuals';
  showCollapse?: boolean;
  sideControls?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(true);
  return (
    <>
      <GlassPane
        strong
        ref={ref}
        role="region"
        aria-label={title}
        className={['ogm-editor-panel', layout && `ogm-editor-panel-${layout}`, className].filter(Boolean).join(' ')}
        data-expanded={expanded}
      >
        <header className="ogm-editor-panel-header">
          <h2>{title}</h2>
          {headerActions}
          {showCollapse && (
            <GlassOrb
              size="sm"
              aria-label={expanded ? 'Collapse panel' : 'Expand panel'}
              aria-expanded={expanded}
              aria-controls={id}
              onClick={() => setExpanded((open) => !open)}
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={expanded ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} />
              </svg>
            </GlassOrb>
          )}
        </header>
        <div id={id} className="ogm-editor-panel-content" hidden={!expanded}>
          <div className="ogm-editor-panel-body">{children}</div>
          {footer && <footer className="ogm-editor-panel-footer">{footer}</footer>}
        </div>
      </GlassPane>
      {expanded && sideControls}
    </>
  );
}

type Pick = { id: string; label: string; icon: ReactNode; onPick(): void; active?: boolean };

export function GlassEditorRail({ picks, className }: { picks: readonly Pick[]; className?: string }) {
  return (
    <GlassPane
      role="navigation"
      aria-label="Editor panels"
      className={['ogm-editor-picks', className].filter(Boolean).join(' ')}
    >
      {picks.map(({ id, label, icon, onPick, active }) => (
        <GlassOrb key={id} aria-label={label} pressed={active ?? false} onClick={onPick} className="ogm-editor-pick">
          {icon}
        </GlassOrb>
      ))}
    </GlassPane>
  );
}

export function GlassEditorSearch({ value, onValueChange }: { value: string; onValueChange(value: string): void }) {
  return (
    <div className="ogm-editor-search">
      <Icon name="search" aria-hidden="true" />
      <GlassInput
        type="search"
        aria-label="Search assets"
        placeholder="Search"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
      />
    </div>
  );
}

export function GlassEditorChip({ label, selected, onPick }: { label: string; selected: boolean; onPick(): void }) {
  return (
    <GlassButton className="ogm-editor-chip" pressed={selected} onClick={onPick}>
      {label}
    </GlassButton>
  );
}

export function GlassEditorThumbnail({
  label,
  url,
  selected,
  onPick,
}: {
  label: string;
  url?: string;
  selected: boolean;
  onPick(): void;
}) {
  return (
    <GlassButton className="ogm-editor-thumbnail" aria-label={label} title={label} pressed={selected} onClick={onPick}>
      {url ? <img src={url} alt="" loading="lazy" draggable={false} /> : <span>{label}</span>}
    </GlassButton>
  );
}
