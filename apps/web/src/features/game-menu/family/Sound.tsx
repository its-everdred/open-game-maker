import { Icon } from '../../../components/Icon';

export type SoundSlider = { label: string; icon: string; value: number; onChange(value: number): void };

/** Sound opens downward inside the same panel: full-width sliders, then Mute (and Haptics where the game has them). */
export function SoundBlock({
  open,
  sliders,
  muted,
  onMute,
  haptics,
  onHaptics,
}: {
  open: boolean;
  sliders: readonly SoundSlider[];
  muted: boolean;
  onMute(muted: boolean): void;
  haptics?: boolean;
  onHaptics?(on: boolean): void;
}) {
  return (
    <div className={`mf-sound${open ? ' is-on' : ''}`} inert={!open}>
      {open ? (
        <div>
          {sliders.map((slider) => {
            const value = muted ? 0 : Math.round(slider.value * 100);
            return (
              <label key={slider.label} className="mf-vol">
                <Icon name={slider.icon} />
                <input
                  type="range"
                  min="0"
                  max="100"
                  aria-label={slider.label}
                  value={value}
                  style={{ '--v': `${value}%` } as React.CSSProperties}
                  onChange={(event) => {
                    const next = Number(event.target.value) / 100;
                    slider.onChange(next);
                    if (muted && next > 0) onMute(false);
                  }}
                />
              </label>
            );
          })}
          <div className="mf-toggles">
            <button type="button" className="mf-chip mf-glass" aria-pressed={muted} onClick={() => onMute(!muted)}>
              <Icon name="volumeOff" />
              Mute
            </button>
            {onHaptics ? (
              <button
                type="button"
                className="mf-chip mf-glass"
                aria-pressed={haptics}
                onClick={() => onHaptics(!haptics)}
              >
                <Icon name="haptics" />
                Haptics
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
