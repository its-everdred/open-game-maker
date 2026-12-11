import type { ReactNode } from 'react';
import { Icon } from '../Icon';
import { GlassRow } from './Glass';
import { GlassMenuItem } from './GlassChrome';
import './glass.css';

type Props = {
  title: string;
  detail?: string;
  image?: string | null;
  metrics?: ReactNode;
  disclosure?: { expanded: boolean; controls: string; toggle(): void };
};

/** A readable title and metrics over an optional, decorative cover from the work itself. */
export function GlassWorkCard({ title, detail, image, metrics, disclosure }: Props) {
  const className = image ? 'ogm-work-card ogm-work-card-illustrated' : 'ogm-work-card';
  const contents = (
    <>
      {image && <img className="ogm-work-card-media" src={image} alt="" loading="lazy" />}
      <span className="ogm-work-card-copy">
        <span>{title}</span>
        {detail && <small>{detail}</small>}
      </span>
      {metrics && <span className="ogm-work-card-metrics">{metrics}</span>}
      {disclosure && <Icon name={disclosure.expanded ? 'caretUp' : 'caretRight'} />}
    </>
  );

  return disclosure ? (
    <GlassMenuItem
      className={className}
      aria-expanded={disclosure.expanded}
      aria-controls={disclosure.controls}
      onClick={disclosure.toggle}
    >
      {contents}
    </GlassMenuItem>
  ) : (
    <GlassRow className={className}>{contents}</GlassRow>
  );
}
