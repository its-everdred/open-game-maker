import { useEffect } from 'react';

import type { Presence } from '@ogm/contracts';

import { GlassSegmented } from '../../components/glass';

type WatcherOverlayProps = {
  branchName: string;
  camera?: 'follow' | 'free';
  catchingUp?: boolean;
  onCamera?: (mode: 'follow' | 'free') => void;
  onSelection?: (ids: readonly string[]) => void;
  presence: Presence;
  version?: string;
};

const CAMERA_MODES = [
  { value: 'follow', label: 'Follow' },
  { value: 'free', label: 'Free' },
] as const;

export function WatcherOverlay({
  branchName,
  camera = 'follow',
  catchingUp = false,
  onCamera,
  onSelection,
  presence,
  version,
}: WatcherOverlayProps) {
  useEffect(() => {
    onSelection?.(presence.privateMode ? [] : presence.selection);
  }, [onSelection, presence.privateMode, presence.selection]);

  return (
    <aside className="watcher-overlay" aria-label="Room status">
      {onCamera ? (
        <GlassSegmented
          className="watcher-camera"
          label="Camera"
          value={camera}
          options={CAMERA_MODES}
          onValueChange={(mode) => onCamera(mode as 'follow' | 'free')}
        />
      ) : null}
      <span className="room-version-badge">{version === undefined ? branchName : `${branchName} · v${version}`}</span>
      <div className="watcher-status" aria-live="polite">
        {catchingUp ? <span role="status">catching up</span> : null}
        {presence.privateMode ? <span>talking to the builder…</span> : null}
        {presence.building ? (
          <span>
            building… {presence.building.label} {Math.round(presence.building.pct)}%
          </span>
        ) : null}
      </div>
    </aside>
  );
}
