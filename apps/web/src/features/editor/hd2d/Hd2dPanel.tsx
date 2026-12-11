import { useState, type ReactNode } from 'react';

import { Icon } from '../../../components/Icon';
import { GlassButton, GlassOrb, GlassPane, GlassSegmented, GlassSlider, GlassSwitch } from '../../../components/glass';
import {
  anyWeather,
  FOCUS_MODES,
  readable,
  setFocusMode,
  shaftWeathers,
  slidersFor,
  TABS,
  toggleShaftWeather,
  weathers,
  type Slider,
  type TabId,
} from './controls';
import { useHd2dDraft, type Hd2dPanelProps } from './useHd2dDraft';
import './hd2d-panel.css';

/** Detailed lighting tool retained for edit sessions that cannot mount the panel rail. */
export function Hd2dPanel(props: Hd2dPanelProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabId>('shafts');
  const lighting = useHd2dDraft(props);
  if (!lighting) return null;
  const { draft, weather, push, toggleClouds, toggleShafts, revert, save, changed, saving } = lighting;

  const shafts = draft.lighting.shafts;
  const clouds = draft.lighting.clouds;
  const offered = weathers(draft, weather);
  const allowed = shaftWeathers(draft);

  return (
    <div className="hd2d-layer">
      <GlassOrb
        className="hd2d-toggle"
        aria-label="Lighting"
        pressed={open}
        aria-controls="hd2d-panel"
        onClick={() => setOpen((was) => !was)}
      >
        <Icon name="sun" />
      </GlassOrb>
      <GlassPane strong role="region" id="hd2d-panel" className="hd2d-panel" hidden={!open} aria-label="Lighting">
        <div className="hd2d-tabs">
          <div className="hd2d-tablist">
            <GlassSegmented
              label="Lighting controls"
              value={tab}
              options={TABS.map((entry) => ({
                value: entry.id,
                label: <Icon name={entry.icon} />,
                ariaLabel: entry.label,
              }))}
              onValueChange={(value) => setTab(value as TabId)}
            />
          </div>
          <GlassOrb
            size="sm"
            className="hd2d-reset"
            aria-label="Reset lighting"
            disabled={!changed || saving}
            onClick={revert}
          >
            <Icon name="replay" />
          </GlassOrb>
          {props.onSave && (
            <GlassOrb
              size="sm"
              className="hd2d-save"
              aria-label="Save lighting"
              disabled={!changed || saving}
              onClick={() => void save()}
            >
              <Icon name="check" />
            </GlassOrb>
          )}
        </div>
        <div className="hd2d-body" role="group" aria-label={TABS.find((entry) => entry.id === tab)!.label}>
          {tab === 'shafts' && <Switch label="Sun shafts" on={shafts !== undefined} onChange={toggleShafts} />}
          {tab === 'clouds' && <Switch label="Cloud shadows" on={clouds !== undefined} onChange={toggleClouds} />}
          {tab === 'focus' && (
            <Chips label="Focus">
              {FOCUS_MODES.map((mode) => (
                <Chip
                  key={mode.id}
                  label={mode.label}
                  pressed={draft.focus.mode === mode.id}
                  onPress={() => push(setFocusMode(draft, mode.id))}
                />
              ))}
            </Chips>
          )}
          {tab === 'weather' && (
            <>
              <Chips label="Preview">
                {offered.map((name) => (
                  <Chip
                    key={name}
                    label={readable(name)}
                    pressed={weather === name}
                    onPress={() => push(draft, name)}
                  />
                ))}
              </Chips>
              {shafts && (
                <Chips label="Shafts in">
                  <Chip label="Any" pressed={allowed === undefined} onPress={() => push(anyWeather(draft))} />
                  {offered.map((name) => (
                    <Chip
                      key={name}
                      label={readable(name)}
                      pressed={allowed?.includes(name) ?? false}
                      onPress={() => push(toggleShaftWeather(draft, name, offered))}
                    />
                  ))}
                </Chips>
              )}
            </>
          )}
          {slidersFor(tab, draft).map((control) => (
            <Range key={control.id} control={control} onChange={(value) => push(control.set(draft, value))} />
          ))}
        </div>
      </GlassPane>
    </div>
  );
}

function Range({ control, onChange }: { control: Slider; onChange(value: number): void }) {
  return (
    <label className="hd2d-range">
      <span>{control.label}</span>
      <output>{control.shown}</output>
      <GlassSlider
        aria-label={control.label}
        min={control.min}
        max={control.max}
        step={control.step}
        value={control.value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      />
    </label>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange(on: boolean): void }) {
  return (
    <label className="hd2d-switch">
      <span>{label}</span>
      <GlassSwitch aria-label={label} checked={on} onCheckedChange={onChange} />
    </label>
  );
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="hd2d-chips" role="group" aria-label={label}>
      <span className="hd2d-chips-label">{label}</span>
      {children}
    </div>
  );
}

function Chip({ label, pressed, onPress }: { label: string; pressed: boolean; onPress(): void }) {
  return (
    <GlassButton size="sm" className="hd2d-chip" pressed={pressed} onClick={onPress}>
      {label}
    </GlassButton>
  );
}
