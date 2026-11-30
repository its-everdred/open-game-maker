import { useEffect, useState } from 'react';
import { GlassButton } from '../Glass';
import { GlassDialog } from '../GlassDialog';
import { PreviewIcon } from './PreviewIcon';
import './sheet-preview.css';

type Props = {
  source: string;
  title: string;
  columns: number;
  rows: number;
  frames: number;
  fps: number;
  frameIndices?: readonly number[];
  frameAspect?: number;
  screenshots?: readonly string[];
};
/** Playback for a uniformly gridded sheet, plus its stills. */
export function SheetPreview({
  source,
  title,
  columns,
  rows,
  frames,
  fps,
  frameIndices,
  frameAspect = 1,
  screenshots = [],
}: Props) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const count = frameIndices?.length || Math.max(1, Math.min(Math.floor(frames) || 1, Math.max(1, columns * rows)));
  const cols = Math.max(1, Math.floor(columns) || 1);
  const rowCount = Math.max(1, Math.floor(rows) || 1);
  const index = frame % count;
  const current = frameIndices?.[index] ?? index;
  useEffect(() => {
    setFrame(0);
  }, [source]);
  useEffect(() => {
    if (!playing || !Number.isFinite(fps) || fps <= 0) return;
    const timer = window.setInterval(() => setFrame((value) => (value + 1) % count), 1000 / fps);
    return () => window.clearInterval(timer);
  }, [playing, fps, count]);
  const x = cols === 1 ? 0 : ((current % cols) * 100) / (cols - 1);
  const y = rowCount === 1 ? 0 : (Math.floor(current / cols) * 100) / (rowCount - 1);
  return (
    <div className="ogm-sheet-preview">
      <div
        role="img"
        aria-label={title}
        className="ogm-sheet-frame"
        style={{
          aspectRatio: Number.isFinite(frameAspect) && frameAspect > 0 ? frameAspect : 1,
          backgroundImage: `url(${JSON.stringify(source)})`,
          backgroundSize: `${cols * 100}% ${rowCount * 100}%`,
          backgroundPosition: `${x}% ${y}%`,
        }}
      />
      <GlassButton aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>
        <PreviewIcon name={playing ? 'pause' : 'play'} />
      </GlassButton>
      <div className="ogm-sheet-strip">
        {screenshots.map((image, index) => (
          <button
            type="button"
            key={image}
            aria-label={`Open screenshot ${index + 1}`}
            onClick={() => setLightbox(index)}
          >
            <img src={image} alt="" />
          </button>
        ))}
      </div>
      {lightbox !== null && (
        <GlassDialog onClose={() => setLightbox(null)} title={title}>
          <img className="ogm-sheet-lightbox" src={screenshots[lightbox]} alt={title} />
        </GlassDialog>
      )}
    </div>
  );
}
