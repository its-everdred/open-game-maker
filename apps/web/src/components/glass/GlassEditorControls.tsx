import type { ReactNode } from 'react';

import { Icon } from '../Icon';
import { GlassButton, GlassOrb } from './Glass';
import './glass-editor-controls.css';

export function GlassEditorControlGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="ogm-editor-control-group" aria-label={label}>
      <h3>{label}</h3>
      {children}
    </section>
  );
}

/** An editor setting with its current value and optional unsaved marker. */
export function GlassEditorControl({
  label,
  changed,
  value,
  reset,
  children,
}: {
  label: ReactNode;
  changed?: boolean;
  value?: ReactNode;
  reset?: { label: string; onClick(): void };
  children: ReactNode;
}) {
  return (
    <div className={`ogm-editor-control${changed ? ' ogm-editor-control-changed' : ''}`}>
      <span className="ogm-editor-control-label">{label}</span>
      {children}
      {value !== undefined && <output className="ogm-editor-control-value">{value}</output>}
      {reset && (
        <GlassOrb size="sm" className="ogm-editor-control-reset" aria-label={reset.label} onClick={reset.onClick}>
          <Icon name="undo" />
        </GlassOrb>
      )}
    </div>
  );
}

export function GlassEditorChangeCount({ count }: { count: number }) {
  return (
    <span className="ogm-editor-change-count" aria-label={`${count} changed`}>
      {count}
    </span>
  );
}

/** A small, labeled group of fixed color choices. */
export function GlassSwatches({
  label,
  options,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  options: readonly { value: string; label: string; color: string }[];
  value: string;
  onValueChange(value: string): void;
  disabled?: boolean;
}) {
  return (
    <div className="ogm-editor-swatches" role="group" aria-label={label}>
      {options.map((option) => (
        <GlassButton
          key={option.value}
          size="sm"
          className="ogm-editor-swatch"
          aria-label={option.label}
          pressed={value === option.value}
          disabled={disabled}
          style={{ background: option.color }}
          onClick={() => onValueChange(option.value)}
        />
      ))}
    </div>
  );
}
