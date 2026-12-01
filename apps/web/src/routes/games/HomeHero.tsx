import { GlassButton, GlassPane } from '../../components/glass';
import { Cover } from './Cover';
import type { GameSummary } from './types';
import './home-hero.css';

/** The lead game cover opens its sheet; the overlaid actions remain separate keyboard targets. */
export function HomeHero({
  game,
  onOpen,
  onPlay,
  onEdit,
}: {
  game: GameSummary;
  onOpen(): void;
  onPlay?(): void;
  onEdit?(): void;
}) {
  const available = game.creationStatus !== 'creating' && game.creationStatus !== 'failed';
  return (
    <GlassPane className="home-hero">
      <div className="home-hero-art" aria-hidden="true">
        <Cover game={game} hero eager showFallbackTitle={false} />
      </div>
      <div className="home-hero-shade" aria-hidden="true" />
      <button
        className="home-hero-open"
        type="button"
        aria-label={`Open ${game.title}`}
        disabled={!available && game.releaseState !== 'coming_soon'}
        onClick={onOpen}
      />
      <div className="home-hero-meta">
        <strong>{game.title}</strong>
        <div className="home-hero-actions">
          {available && game.canPlay !== false && onPlay && (
            <GlassButton tone="go" size="sm" onClick={onPlay}>
              Play
            </GlassButton>
          )}
          {available && game.canPlay !== false && game.canEdit !== false && onEdit && (
            <GlassButton tone="glassy" accent="create" size="sm" onClick={onEdit}>
              Edit
            </GlassButton>
          )}
        </div>
      </div>
    </GlassPane>
  );
}
