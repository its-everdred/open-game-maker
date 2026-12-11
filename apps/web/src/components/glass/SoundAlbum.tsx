import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { CatalogueIcon } from './CatalogueIcon';
import { GlassButton, GlassOrb, GlassPane } from './Glass';
import { Waveform } from './catalogue/Waveform';
import './catalogue.css';
import './sound-album.css';

function AlbumCover({ cover, tint }: { cover?: string; tint?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="ogm-sound-cover" aria-hidden="true" style={{ '--sound-cover-tint': tint } as CSSProperties}>
      {cover && !failed ? (
        <img src={cover} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <CatalogueIcon name="music" size={24} />
      )}
    </span>
  );
}

/** An album cover and its track list share one glass surface. */
export function SoundAlbum({
  title,
  subtitle,
  count,
  cover,
  coverTint,
  expanded,
  onToggle,
  children,
}: {
  title: string;
  subtitle?: string;
  count: number;
  cover?: string;
  coverTint?: string;
  expanded: boolean;
  onToggle(): void;
  children?: ReactNode;
}) {
  const tracks = useId();
  return (
    <GlassPane className="ogm-sound-album" role="region" aria-label={title}>
      <GlassButton
        className="ogm-sound-album-header"
        tone="ghost"
        shape="card"
        embedded
        block
        aria-label={title}
        aria-expanded={expanded}
        aria-controls={tracks}
        onClick={onToggle}
      >
        <AlbumCover key={cover} cover={cover} tint={coverTint} />
        <span className="ogm-sound-album-info">
          <span className="ogm-sound-album-title">{title}</span>
          {subtitle && subtitle !== title && <span className="ogm-sound-album-subtitle">{subtitle}</span>}
        </span>
        <span className="ogm-sound-album-count">{count}</span>
      </GlassButton>
      <div id={tracks} hidden={!expanded}>
        {expanded && children}
      </div>
    </GlassPane>
  );
}

/** Audio data and contextual actions are supplied by the browser that mounts the track. */
export function SoundTrack({
  title,
  duration,
  peaks,
  progress,
  playing = false,
  onPlay,
  actions,
}: {
  title: string;
  duration?: string;
  peaks: readonly number[];
  progress?: number;
  playing?: boolean;
  onPlay?: () => void;
  actions?: ReactNode;
}) {
  return (
    <div className="ogm-sound-track">
      <GlassOrb
        className="ogm-sound-track-play"
        size="sm"
        tone={playing ? 'info' : 'glass'}
        aria-label={`${playing ? 'Pause' : 'Play'} ${title}`}
        aria-pressed={playing}
        disabled={!onPlay}
        onClick={onPlay}
      >
        <CatalogueIcon name={playing ? 'pause' : 'play'} size={16} />
      </GlassOrb>
      <div className="ogm-sound-track-info">
        <span className="ogm-sound-track-title">{title}</span>
        <div className="ogm-sound-track-metadata">
          <Waveform peaks={peaks} progress={progress} bars={44} />
          <span className="ogm-sound-track-duration" aria-label={duration ? undefined : 'Duration unavailable'}>
            {duration || '—'}
          </span>
        </div>
      </div>
      {actions && (
        <div className="ogm-sound-track-actions" role="group" aria-label={title}>
          {actions}
        </div>
      )}
    </div>
  );
}
