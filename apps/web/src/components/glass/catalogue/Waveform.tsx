import { useId, useMemo } from 'react';

/** Draw a cached envelope without downloading or decoding audio. */
export function Waveform({
  peaks,
  progress = 0,
  bars = 50,
}: {
  peaks: readonly number[];
  progress?: number;
  bars?: number;
}) {
  const clipId = useId();
  const path = useMemo(() => {
    if (!peaks.some((peak) => Number.isFinite(peak) && peak > 0)) return 'M0 25H100';
    return Array.from({ length: bars }, (_, index) => {
      const start = Math.floor((index * peaks.length) / bars);
      const end = Math.max(start + 1, Math.floor(((index + 1) * peaks.length) / bars));
      const peak = Math.max(0, ...peaks.slice(start, end).filter(Number.isFinite));
      const height = Math.max(0.7, Math.min(1, peak) * 20);
      const x = ((index + 0.5) * 100) / bars;
      return `M${x} ${25 - height}V${25 + height}`;
    }).join(' ');
  }, [peaks, bars]);
  const played = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  return (
    <svg className="catalogue-waveform" viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <rect width={played * 100} height="50" />
        </clipPath>
      </defs>
      <path d={path} className="catalogue-waveform-base" />
      <path d={path} clipPath={`url(#${clipId})`} />
    </svg>
  );
}
