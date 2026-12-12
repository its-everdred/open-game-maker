import { useSyncExternalStore } from 'react';
import type { PlayerSettings } from '@ogm/contracts/browser';
import { GlassRow, GlassSegmented } from '../../components/glass';
import { hasSeenGamepad, onFrame } from '../../lib/input/gamepad';

const choices = [
  { value: 'auto', label: 'Auto' },
  { value: 'south', label: 'Bottom' },
  { value: 'east', label: 'Right' },
];

export function ConfirmButtonSetting({
  value,
  onChange,
  rowClassName,
  labelClassName,
}: {
  value: PlayerSettings['confirmButton'];
  onChange(value: PlayerSettings['confirmButton']): void;
  rowClassName: string;
  labelClassName?: string;
}) {
  const padSeen = useSyncExternalStore(onFrame, hasSeenGamepad, () => false);
  if (!padSeen) return null;

  return (
    <GlassRow className={rowClassName}>
      <span className={labelClassName}>Confirm button</span>
      <GlassSegmented
        label="Confirm button"
        value={value ?? 'auto'}
        options={choices}
        onValueChange={(next) => onChange(next === 'south' || next === 'east' ? next : undefined)}
      />
    </GlassRow>
  );
}
