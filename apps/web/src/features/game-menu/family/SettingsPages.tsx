import { useState } from 'react';

import type { GameManifest, PlayerSettings } from '@ogm/contracts/browser';

import { Icon } from '../../../components/Icon';
import { assignableKey } from '../../../routes/game/control-keys';
import { snapOptionNumber } from '../../../routes/game/option-number';

type Options = Record<string, boolean | string | number>;

function keyName(code: string): string {
  const arrows: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
  return arrows[code] ?? code.replace(/^(Key|Digit)/u, '').replace(/^(Shift|Control|Alt)(Left|Right)$/u, '$1');
}

/** One row per action with its main and second key; tap a key, press the new one. */
export function ControlsPage({
  actions,
  bindings,
  reservedKeys,
  onChange,
  onReset,
}: {
  actions: GameManifest['inputs']['actions'];
  bindings?: Record<string, string>;
  reservedKeys?: string[];
  onChange(bindings: Record<string, string>): void;
  onReset(): void;
}) {
  const [capturing, setCapturing] = useState<string>();
  if (!bindings || !Object.keys(bindings).length)
    return (
      <p className="mf-note">{Object.keys(actions).length ? 'Controls are set by this game.' : 'No controls listed'}</p>
    );
  const byAction = new Map<string, string[]>();
  for (const [code, action] of Object.entries(bindings))
    if (code !== 'Escape') byAction.set(action, [...(byAction.get(action) ?? []), code]);
  const columns = Math.max(2, ...[...byAction.values()].map((codes) => codes.length));

  const capture = (code: string) => (event: React.KeyboardEvent) => {
    if (capturing !== code) return;
    if (event.key === 'Tab') return setCapturing(undefined);
    event.preventDefault();
    event.stopPropagation();
    const next = event.code;
    if (next === 'Escape') return setCapturing(undefined);
    if (
      !next ||
      !assignableKey(next, reservedKeys) ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey ||
      next.length > 64 ||
      (next !== code && next in bindings)
    )
      return;
    setCapturing(undefined);
    onChange(Object.fromEntries(Object.entries(bindings).map(([key, value]) => [key === code ? next : key, value])));
  };

  return (
    <>
      <div className="mf-binds-head" aria-hidden="true">
        <span>Action</span>
        <span>Main</span>
        <span>Second</span>
      </div>
      <div className="mf-rows">
        {[...byAction].map(([action, codes]) => (
          <div key={action} className="mf-bind" role="group" aria-label={action}>
            <span>{action}</span>
            {Array.from({ length: columns }, (_, index) => {
              const code = codes[index];
              const alt = index > 0 ? ' is-alt' : '';
              return code === undefined ? (
                <span key={index} className={`mf-key is-alt`} aria-hidden="true" />
              ) : (
                <button
                  key={index}
                  type="button"
                  className={`mf-key${alt}${capturing === code ? ' is-listening' : ''}`}
                  aria-label={`${action}: ${capturing === code ? 'press a key' : code}`}
                  onClick={() => setCapturing(code)}
                  onBlur={() => setCapturing(undefined)}
                  onKeyDown={capture(code)}
                >
                  {capturing === code ? '…' : keyName(code)}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <button type="button" className="mf-btn mf-glass" onClick={onReset}>
        Reset controls
      </button>
    </>
  );
}

export function Switch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange(checked: boolean): void;
}) {
  return (
    <button
      type="button"
      className="mf-switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  );
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  text,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  text: string;
  onChange(value: number): void;
}) {
  return (
    <label className="mf-row mf-ctl">
      <span>{label}</span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--v': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onChange={(event) => {
          const next = event.currentTarget.valueAsNumber;
          if (Number.isFinite(next)) onChange(next);
        }}
      />
      <output>{text}</output>
    </label>
  );
}

export function AccessibilityPage({
  settings,
  onChange,
}: {
  settings: PlayerSettings;
  onChange(patch: Partial<PlayerSettings>): void;
}) {
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  const slider = (label: string, key: 'textScale' | 'shakeStrength' | 'effectIntensity', min: number, max: number) => (
    <Slider
      label={label}
      min={min}
      max={max}
      step={key === 'textScale' ? 0.05 : 0.1}
      value={settings[key] ?? 1}
      text={percent(settings[key] ?? 1)}
      onChange={(value) => onChange({ [key]: value })}
    />
  );
  const toggle = (label: string, key: 'reduceMotion' | 'reduceFlash') => (
    <div className="mf-row">
      <span>{label}</span>
      <Switch label={label} checked={settings[key] ?? false} onChange={(value) => onChange({ [key]: value })} />
    </div>
  );
  return (
    <div className="mf-rows">
      {slider('Text size', 'textScale', 0.75, 2)}
      {toggle('Reduce motion', 'reduceMotion')}
      {toggle('Reduce flashing', 'reduceFlash')}
      {slider('Screen shake', 'shakeStrength', 0, 1)}
      {slider('Effect intensity', 'effectIntensity', 0, 1)}
    </div>
  );
}

export function GameOptionsPage({
  options,
  values,
  onChange,
}: {
  options: NonNullable<GameManifest['gameOptions']>;
  values: Options;
  onChange(values: Options): void;
}) {
  const set = (id: string, value: boolean | string | number) => onChange({ ...values, [id]: value });
  return (
    <div className="mf-rows">
      {options.map((option) => {
        if (option.kind === 'toggle') {
          const value = values[option.id];
          return (
            <div key={option.id} className="mf-row">
              <span>{option.label}</span>
              <Switch
                label={option.label}
                checked={typeof value === 'boolean' ? value : option.default}
                onChange={(next) => set(option.id, next)}
              />
            </div>
          );
        }
        if (option.kind === 'choice')
          return (
            <label key={option.id} className="mf-row mf-ctl">
              <span>{option.label}</span>
              <select
                aria-label={option.label}
                value={String(values[option.id] ?? option.default)}
                onChange={(event) => set(option.id, event.currentTarget.value)}
              >
                {option.choices.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </label>
          );
        const value = Number(values[option.id] ?? option.default);
        return (
          <Slider
            key={option.id}
            label={option.label}
            min={option.min}
            max={option.max}
            step={option.step}
            value={value}
            text={String(value)}
            onChange={(next) => set(option.id, snapOptionNumber(next, option.min, option.max, option.step))}
          />
        );
      })}
    </div>
  );
}

/**
 * The run-start sheet's options (#2187, approved design #2041 `menu=start`): one tile per option, choices as a
 * segmented row, numbers as a stepper, then Play.
 */
export function RunOptionsPage({
  options,
  values,
  onChange,
  onPlay,
  playRef,
}: {
  options: NonNullable<GameManifest['gameOptions']>;
  values: Options;
  onChange(values: Options): void;
  onPlay(): void;
  playRef?: React.Ref<HTMLButtonElement>;
}) {
  const set = (id: string, value: boolean | string | number) => onChange({ ...values, [id]: value });
  return (
    <div className="mf-opts">
      {options.map((option) => {
        if (option.kind === 'toggle') {
          const value = values[option.id];
          return (
            <div key={option.id} className="mf-optl is-toggle">
              <span>{option.label}</span>
              <Switch
                label={option.label}
                checked={typeof value === 'boolean' ? value : option.default}
                onChange={(next) => set(option.id, next)}
              />
            </div>
          );
        }
        if (option.kind === 'choice') {
          const value = String(values[option.id] ?? option.default);
          return (
            <div key={option.id} className="mf-optl">
              <span>{option.label}</span>
              <span className="mf-vis" role="group" aria-label={option.label}>
                {option.choices.map((choice) => (
                  <button
                    key={choice.value}
                    type="button"
                    aria-pressed={value === choice.value}
                    onClick={() => set(option.id, choice.value)}
                  >
                    {choice.label}
                  </button>
                ))}
              </span>
            </div>
          );
        }
        const value = Number(values[option.id] ?? option.default);
        const step = (direction: number) =>
          set(option.id, snapOptionNumber(value + direction * option.step, option.min, option.max, option.step));
        return (
          <div key={option.id} className="mf-optl">
            <span>{option.label}</span>
            <span className="mf-stepper">
              <button
                type="button"
                className="mf-orb is-sm mf-glass"
                aria-label={`Lower ${option.label.toLowerCase()}`}
                disabled={value <= option.min}
                onClick={() => step(-1)}
              >
                <Icon name="caretLeft" />
              </button>
              <output aria-live="polite">{value}</output>
              <button
                type="button"
                className="mf-orb is-sm mf-glass"
                aria-label={`Higher ${option.label.toLowerCase()}`}
                disabled={value >= option.max}
                onClick={() => step(1)}
              >
                <Icon name="caretRight" />
              </button>
            </span>
          </div>
        );
      })}
      <button ref={playRef} type="button" className="mf-btn is-go" onClick={onPlay}>
        <Icon name="play" />
        Play
      </button>
    </div>
  );
}
