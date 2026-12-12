import type { PlayerSettings } from '@ogm/contracts/browser';

import { GlassRow, GlassSegmented } from '../../components/glass';
import { Icon } from '../../components/Icon';
import './touch-control-settings.css';

type TouchSettings = Pick<PlayerSettings, 'onScreenControls' | 'touchSide'>;

const modes = [
  { value: 'auto', label: 'Auto' },
  { value: 'show', label: 'Show' },
  { value: 'hide', label: 'Hide' },
];
const sides = [
  { value: 'left', ariaLabel: 'Left', label: <Icon name="touchControlsLeft" className="touch-control-side-icon" /> },
  { value: 'right', ariaLabel: 'Right', label: <Icon name="touchControlsRight" className="touch-control-side-icon" /> },
];

/** Shared by device Settings and the game's Controls page. */
export function TouchControlSettings({
  settings,
  onSettings,
}: {
  settings: TouchSettings;
  onSettings(patch: TouchSettings): void;
}) {
  const mode = settings.onScreenControls ?? 'auto';
  return (
    <>
      <GlassRow className="settings-row touch-control-setting" surface="card">
        <span className="touch-control-setting-label">On-screen</span>
        <GlassSegmented
          label="On-screen controls"
          value={mode}
          options={modes}
          onValueChange={(value) =>
            onSettings({ onScreenControls: value === 'show' || value === 'hide' ? value : 'auto' })
          }
        />
      </GlassRow>
      <GlassRow className="settings-row touch-control-setting" surface="card" data-muted={mode === 'hide' || undefined}>
        <span className="touch-control-setting-label">Buttons</span>
        <GlassSegmented
          label="Touch buttons side"
          value={settings.touchSide ?? 'right'}
          options={sides}
          disabled={mode === 'hide'}
          dimDisabledGroup
          onValueChange={(value) => onSettings({ touchSide: value === 'left' ? 'left' : 'right' })}
        />
      </GlassRow>
    </>
  );
}
