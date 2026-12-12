import { useId, type CSSProperties, type ReactNode, type Ref } from 'react';
import { GlassButton, GlassOrb, GlassPane } from './Glass';
import { CatalogueIcon } from './CatalogueIcon';
import { Waveform } from './catalogue/Waveform';
import { activateGlassOnEnter } from './activation';
import './sound-album.css';

function SoundCover({ cover, tint }: { cover?: string; tint?: string }) {
  return (
    <span className="ogm-sound-cover" style={{ '--sound-cover-tint': tint } as CSSProperties}>
      {cover ? <img src={cover} alt="" loading="lazy" /> : <CatalogueIcon name="music" size={24} />}
    </span>
  );
}

export function SoundAlbum({
  title,
  subtitle,
  cover,
  coverTint,
  count,
  expanded = true,
  onToggle,
  onOpen,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  cover?: string;
  coverTint?: string;
  count: number;
  expanded?: boolean;
  onToggle?(): void;
  onOpen?(): void;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const tracks = useId();
  const details = (
    <>
      <SoundCover cover={cover} tint={coverTint} />
      <span className="ogm-sound-album-info">
        <span className="ogm-sound-album-title">{title}</span>
        {subtitle && subtitle !== title && <span className="ogm-sound-album-subtitle">{subtitle}</span>}
      </span>
    </>
  );
  return (
    <GlassPane className="ogm-sound-album" role="region" aria-label={title}>
      <div className="ogm-sound-album-heading">
        {onToggle || onOpen ? (
          <GlassButton
            tone="ghost"
            embedded
            className="ogm-sound-album-header"
            aria-label={title}
            aria-expanded={onToggle ? expanded : undefined}
            aria-controls={onToggle ? tracks : undefined}
            onClick={onToggle ?? onOpen}
            onKeyDown={activateGlassOnEnter}
          >
            {details}
          </GlassButton>
        ) : (
          <div className="ogm-sound-album-header">{details}</div>
        )}
        <span className="ogm-sound-album-count">{count}</span>
        {actions}
      </div>
      <div id={tracks} hidden={!expanded}>
        {expanded && children}
      </div>
    </GlassPane>
  );
}

export type SoundReviewMark = 'selected' | 'mixed' | 'allowed' | 'disliked' | 'empty';

export function SoundReviewButton({
  title,
  mark,
  onToggle,
  disabled,
}: {
  title: string;
  mark: SoundReviewMark;
  onToggle(): void;
  disabled?: boolean;
}) {
  const selected = mark === 'selected';
  const label =
    mark === 'allowed' || mark === 'disliked'
      ? `${title}, ${mark}. Select`
      : `${selected ? 'Deselect' : 'Select'} ${title}`;
  const icon = { selected: 'check', mixed: 'minus', allowed: 'like', disliked: 'dislike', empty: '' }[mark];
  return (
    <GlassOrb
      size="sm"
      tone={selected ? 'info' : mark === 'allowed' ? 'go' : mark === 'disliked' ? 'danger' : 'glass'}
      aria-label={label}
      role="checkbox"
      aria-checked={mark === 'mixed' ? 'mixed' : selected}
      className="ogm-sound-review"
      data-mark={mark}
      disabled={disabled}
      onClick={onToggle}
      onKeyDown={activateGlassOnEnter}
    >
      {icon && <CatalogueIcon name={icon} size={16} />}
    </GlassOrb>
  );
}

/** Audio data and contextual actions are supplied by the browser that mounts the track. */
export function SoundTrack({
  title,
  cover,
  coverTint,
  duration,
  peaks,
  progress,
  playing = false,
  current = playing,
  selected,
  disliked,
  onPlay,
  onSelect,
  actions,
  trackRef,
}: {
  title: string;
  cover?: string;
  coverTint?: string;
  duration?: string;
  peaks: readonly number[];
  progress?: number;
  playing?: boolean;
  current?: boolean;
  selected?: boolean;
  disliked?: boolean;
  onPlay?: () => void;
  onSelect?: () => void;
  actions?: ReactNode;
  trackRef?: Ref<HTMLDivElement>;
}) {
  const durationId = useId();
  const info = (
    <>
      <span className="ogm-sound-track-title">{title}</span>
      <Waveform peaks={peaks} progress={progress} />
      <span
        id={durationId}
        className="ogm-sound-track-duration"
        aria-label={duration ? undefined : 'Duration unavailable'}
      >
        {duration || '—'}
      </span>
    </>
  );
  return (
    <div
      className="ogm-sound-track"
      ref={trackRef}
      data-current={current}
      data-selected={selected}
      data-disliked={disliked}
    >
      <GlassButton
        className="ogm-sound-track-play"
        tone="ghost"
        embedded
        aria-label={`${playing ? 'Pause' : 'Play'} ${title}`}
        aria-pressed={playing}
        disabled={!onPlay}
        onClick={onPlay}
        onKeyDown={activateGlassOnEnter}
      >
        <SoundCover cover={cover} tint={coverTint} />
        <span className="ogm-sound-play-overlay">
          <CatalogueIcon name={playing ? 'pause' : 'play'} size={22} />
        </span>
      </GlassButton>
      {onSelect ? (
        <GlassButton
          className="ogm-sound-track-info"
          tone="ghost"
          embedded
          aria-label={title}
          aria-describedby={duration ? durationId : undefined}
          aria-pressed={selected}
          onClick={onSelect}
          onKeyDown={activateGlassOnEnter}
        >
          {info}
        </GlassButton>
      ) : (
        <div className="ogm-sound-track-info">{info}</div>
      )}
      {actions}
    </div>
  );
}
