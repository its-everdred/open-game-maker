import type { ReactNode } from 'react';
import { Icon } from '../Icon';
import { GlassProgress, GlassRow } from './Glass';
import { GlassMenuItem } from './GlassChrome';
import './glass-work-card.css';

type Props = {
  title: string;
  detail?: string;
  image?: string | null;
  metrics?: ReactNode;
  variant?: 'game' | 'activity' | 'board' | 'build-order' | 'timeline';
  progress?: number | null;
  progressTone?: 'work' | 'you' | 'done';
  compact?: boolean;
  leading?: ReactNode;
  selected?: boolean;
  blocked?: boolean;
  status?: ReactNode;
  className?: string;
  onSelect?(): void;
  disclosure?: { expanded: boolean; controls: string; toggle(): void };
};

/** A readable title and metrics over an optional, decorative cover from the work itself. */
export function GlassWorkCard({
  title,
  detail,
  image,
  metrics,
  variant,
  progress,
  progressTone,
  compact,
  leading,
  selected,
  blocked,
  status,
  className,
  onSelect,
  disclosure,
}: Props) {
  const ticketCard = variant === 'activity' || variant === 'board' || variant === 'build-order';
  const cardClass = [
    'ogm-work-card',
    ticketCard && 'ogm-card-surface',
    image && 'ogm-work-card-illustrated',
    variant && `ogm-work-card-${variant}`,
    compact && 'ogm-work-card-compact',
    selected && 'ogm-work-card-selected',
    blocked && 'ogm-work-card-blocked',
    progressTone === 'you' && 'ogm-work-card-attention',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  const cover = image ? <img className="ogm-work-card-media" src={image} alt="" loading="lazy" /> : null;
  if (variant === 'timeline') {
    return (
      <span className={cardClass} title={title}>
        {cover}
        <span className="ogm-work-card-title">{title}</span>
      </span>
    );
  }

  const percent = progress != null && Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : null;
  const progressLabel = ticketCard ? `${title} progress` : 'Minerals share';
  const percentLabel =
    ticketCard && !compact && percent != null ? (
      <span className="ogm-work-card-percent" data-tone={progressTone}>
        {Math.round(percent)}%
      </span>
    ) : null;
  const contents = (
    <>
      {cover}
      {leading && (
        <span className="ogm-work-card-leading" aria-hidden="true">
          {leading}
        </span>
      )}
      <span className="ogm-work-card-copy">
        <span className="ogm-work-card-heading">
          <span className="ogm-work-card-title">{title}</span>
          {variant !== 'board' && percentLabel}
        </span>
        {!ticketCard && detail && <small>{detail}</small>}
        {!compact && percent != null && (
          <GlassProgress
            as="span"
            className="ogm-work-card-progress"
            tone={progressTone ?? (ticketCard ? 'work' : 'minerals')}
            label={progressLabel}
            value={percent}
            aria-hidden="true"
          />
        )}
        {variant === 'board' && percentLabel}
        {!compact && (status || (ticketCard && detail)) && (
          <span className="ogm-work-card-status-line">
            {status}
            {ticketCard && detail && <small>{detail}</small>}
          </span>
        )}
      </span>
      {compact && status}
      {metrics != null && <span className="ogm-work-card-metrics">{metrics}</span>}
      {disclosure && <Icon name={disclosure.expanded ? 'caretUp' : 'caretRight'} />}
    </>
  );

  const interact = disclosure?.toggle ?? onSelect;
  return interact ? (
    <GlassMenuItem
      className={cardClass}
      aria-expanded={disclosure?.expanded}
      aria-controls={disclosure?.controls}
      aria-pressed={disclosure ? undefined : selected}
      aria-description={blocked ? 'Blocked by a dependency' : undefined}
      onClick={interact}
    >
      {contents}
    </GlassMenuItem>
  ) : (
    <GlassRow className={cardClass}>{contents}</GlassRow>
  );
}
