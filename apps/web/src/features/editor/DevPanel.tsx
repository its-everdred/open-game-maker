import { useId, useState, type ReactNode } from 'react';

import { GlassButton, GlassOrb, GlassPane, GlassSegmented } from '../../components/glass';
import './dev-panel.css';

type DevPanelProps = {
  title: string;
  changed: number;
  children: ReactNode;
  onRevert(): void;
  onSave(): void;
  saving?: boolean;
  saveDisabled?: boolean;
  error?: string;
  /** Before/after split over the game; the toggle shows only while the panel has unsaved changes. */
  compare?: { on: boolean; onChange(on: boolean): void };
};

/** The shared frame for a game-declared editor panel. */
export function DevPanel({
  title,
  changed,
  children,
  onRevert,
  onSave,
  saving = false,
  saveDisabled = false,
  error,
  compare,
}: DevPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const bodyId = useId();
  return (
    <GlassPane strong role="region" className="dev-panel" aria-label={title}>
      <header className="dev-panel-header">
        <h2>{title}</h2>
        {changed > 0 ? (
          <span className="dev-panel-count" aria-label={`${changed} changed`}>
            {changed}
          </span>
        ) : null}
        {compare && changed > 0 ? (
          <div className="dev-panel-compare">
            <GlassSegmented
              label="Compare"
              value={compare.on ? 'split' : 'off'}
              options={[
                { value: 'split', label: 'Split' },
                { value: 'off', label: 'Off' },
              ]}
              onValueChange={(value) => compare.onChange(value === 'split')}
            />
          </div>
        ) : null}
        <GlassOrb
          size="sm"
          className="dev-panel-collapse"
          aria-label={expanded ? 'Collapse panel' : 'Expand panel'}
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded(!expanded)}
        >
          <span aria-hidden="true">{expanded ? '⌄' : '⌃'}</span>
        </GlassOrb>
      </header>
      <div id={bodyId} className="dev-panel-content" hidden={!expanded}>
        <div className="dev-panel-body">
          {error ? <p role="alert">{error}</p> : null}
          {children}
        </div>
        <footer className="dev-panel-footer">
          <GlassButton tone="ghost" size="sm" onClick={onRevert} disabled={changed === 0 || saving}>
            Revert
          </GlassButton>
          <GlassButton tone="go" size="sm" onClick={onSave} disabled={changed === 0 || saving || saveDisabled}>
            Save as default
          </GlassButton>
        </footer>
      </div>
    </GlassPane>
  );
}
