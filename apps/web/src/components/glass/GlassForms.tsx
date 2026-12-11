import type { CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import './glass.css';

type Segment = { value: string; label: ReactNode; ariaLabel?: string; disabled?: boolean };
/**
 * A row of pill choices. `tabs` makes it a tab list (role tablist, each choice a tab with aria-selected) for a control
 * that switches panels; otherwise it is a group of pressed toggles. `className` is for the screen's layout only.
 */
export function GlassSegmented({
  label,
  value,
  options,
  onValueChange,
  disabled = false,
  tabs = false,
  className,
}: {
  label: string;
  value: string;
  options: readonly Segment[];
  onValueChange(value: string): void;
  disabled?: boolean;
  tabs?: boolean;
  className?: string;
}) {
  return (
    <div
      className={['ogm-glass-segmented', className].filter(Boolean).join(' ')}
      role={tabs ? 'tablist' : 'group'}
      aria-label={label}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role={tabs ? 'tab' : undefined}
          disabled={disabled || option.disabled}
          aria-label={option.ariaLabel}
          aria-pressed={tabs ? undefined : option.value === value}
          aria-selected={tabs ? option.value === value : undefined}
          onClick={() => onValueChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

type SliderProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'min' | 'max'> & {
  value: number;
  min?: number;
  max?: number;
};
export function GlassSlider({ value, min = 0, max = 100, className, style, ...props }: SliderProps) {
  const low = Number.isFinite(min) ? min : 0;
  const high = Number.isFinite(max) && max > low ? max : low + 1;
  const bounded = Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;
  const requestedStep = Number(props.step);
  const step = Number.isFinite(requestedStep) && requestedStep > 0 ? requestedStep : 1;
  const stepsToMax = (high - low) / step;
  const maxSteps = Math.floor(stepsToMax + Number.EPSILON * Math.max(1, Math.abs(stepsToMax)) * 4);
  const current =
    props.step === 'any'
      ? bounded
      : Number((low + Math.min(Math.round((bounded - low) / step), maxSteps) * step).toPrecision(15));
  const fill = `${((current - low) / (high - low)) * 100}%`;
  return (
    <input
      {...props}
      type="range"
      min={low}
      max={high}
      value={current}
      className={['ogm-glass-slider', className].filter(Boolean).join(' ')}
      style={{ ...style, '--ogm-slider-fill': fill } as CSSProperties}
    />
  );
}

export function GlassField({ id, label, children }: { id: string; label: ReactNode; children: ReactNode }) {
  return (
    <div className="ogm-glass-field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

export function GlassSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={['ogm-glass-select', className].filter(Boolean).join(' ')}>
      <select {...props}>{children}</select>
    </span>
  );
}

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode };
export function GlassCheckbox({ label, className, ...props }: CheckboxProps) {
  return (
    <label className={['ogm-glass-checkbox', className].filter(Boolean).join(' ')}>
      <input {...props} type="checkbox" />
      <span>{label}</span>
    </label>
  );
}
