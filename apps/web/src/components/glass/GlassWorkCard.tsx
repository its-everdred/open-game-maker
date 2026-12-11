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
  variant?: 'game';
  progress?: number | null;
  leading?: ReactNode;
  selected?: boolean;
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
  leading,
  selected,
  onSelect,
  disclosure,
}: Props) {
  const className = [
    'ogm-work-card',
    image && 'ogm-work-card-illustrated',
    variant === 'game' && 'ogm-work-card-game',
    selected && 'ogm-work-card-selected',
  ]
    .filter(Boolean)
    .join(' ');
  const contents = (
    <>
      {image && <img className="ogm-work-card-media" src={image} alt="" loading="lazy" />}
      {leading && (
        <span className="ogm-work-card-leading" aria-hidden="true">
          {leading}
        </span>
      )}
      <span className="ogm-work-card-copy">
        <span>{title}</span>
        {detail && <small>{detail}</small>}
        {progress != null && (
          <GlassProgress
            as="span"
            className="ogm-work-card-progress"
            tone="minerals"
            label="Minerals share"
            value={progress}
            aria-hidden="true"
          />
        )}
      </span>
      {metrics != null && <span className="ogm-work-card-metrics">{metrics}</span>}
      {disclosure && <Icon name={disclosure.expanded ? 'caretUp' : 'caretRight'} />}
    </>
  );

  const interact = disclosure?.toggle ?? onSelect;
  return interact ? (
    <GlassMenuItem
      className={className}
      aria-expanded={disclosure?.expanded}
      aria-controls={disclosure?.controls}
      aria-pressed={disclosure ? undefined : selected}
      onClick={interact}
    >
      {contents}
    </GlassMenuItem>
  ) : (
    <GlassRow className={className}>{contents}</GlassRow>
  );
}
