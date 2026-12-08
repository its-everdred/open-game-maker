import { useState, type Ref } from 'react';

import type { PlayerSettings } from '@ogm/contracts/browser';

import { Icon } from '../../../components/Icon';
import { SoundBlock } from './Sound';

/**
 * The play menu's root (ticket 2155): Resume, Restart and Leave are direct; Sound, Edit (editors only), the bug report
 * and More are quiet circles under them. `data-part` names are the ones `gm design parity` measures.
 */
export function PlayRoot({
  pauseName,
  countdown,
  settings,
  onSettings,
  resumeRef,
  resumeDisabled,
  editDisabled,
  onResume,
  onRestart,
  onLeave,
  onEdit,
  onBug,
  onMore,
}: {
  pauseName?: string;
  countdown?: number;
  settings: PlayerSettings;
  onSettings(patch: Partial<PlayerSettings>): void;
  resumeRef: Ref<HTMLButtonElement>;
  resumeDisabled?: boolean;
  editDisabled?: boolean;
  onResume(): void;
  onRestart?(): void;
  onLeave?(): void;
  onEdit?(): void;
  onBug?(): void;
  onMore(): void;
}) {
  const [soundOpen, setSoundOpen] = useState(false);
  return (
    <>
      {pauseName ? <p className="mf-note">Paused by {pauseName}</p> : null}
      {countdown !== undefined ? (
        <p className="mf-note" aria-live="polite">
          {countdown}
        </p>
      ) : null}
      <button
        ref={resumeRef}
        type="button"
        className="mf-btn is-go"
        data-part="resume"
        disabled={countdown !== undefined || resumeDisabled}
        onClick={onResume}
      >
        <Icon name="play" className="is-solid" />
        Resume
      </button>
      {onRestart || onLeave ? (
        <div className="mf-pair">
          {onRestart ? (
            <button type="button" className="mf-btn mf-glass" data-part="restart" onClick={onRestart}>
              <Icon name="replay" />
              Restart
            </button>
          ) : null}
          {onLeave ? (
            <button type="button" className="mf-btn mf-glass" onClick={onLeave}>
              <Icon name="signOut" />
              Leave
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="mf-quiet">
        <button
          type="button"
          className="mf-orb mf-glass"
          aria-label="Sound"
          aria-expanded={soundOpen}
          data-part="sound"
          onClick={() => setSoundOpen((open) => !open)}
        >
          <Icon name={settings.mute ? 'volumeOff' : 'volume'} />
        </button>
        {onEdit ? (
          <button type="button" className="mf-orb mf-glass" aria-label="Edit" disabled={editDisabled} onClick={onEdit}>
            <Icon name="edit" />
          </button>
        ) : null}
        {onBug ? (
          <button type="button" className="mf-orb mf-glass" aria-label="Report a bug" onClick={onBug}>
            <Icon name="bug" />
          </button>
        ) : null}
        <button type="button" className="mf-orb mf-glass" aria-label="More" onClick={onMore}>
          <Icon name="more" />
        </button>
      </div>
      <SoundBlock
        open={soundOpen}
        sliders={[
          {
            label: 'Music',
            icon: 'rhythm',
            value: settings.musicVolume ?? 1,
            onChange: (musicVolume) => onSettings({ musicVolume }),
          },
          {
            label: 'Game effects',
            icon: 'volume',
            value: settings.volume,
            onChange: (volume) => onSettings({ volume }),
          },
        ]}
        muted={settings.mute}
        onMute={(mute) => onSettings({ mute })}
        haptics={settings.haptics ?? true}
        onHaptics={(haptics) => onSettings({ haptics })}
      />
    </>
  );
}
