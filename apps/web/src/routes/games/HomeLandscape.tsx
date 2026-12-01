import { GlassButton, GlassPane, GlassTag } from '../../components/glass';
import { Icon } from '../../components/Icon';
import { Cover } from './Cover';
import { gameTags, type GameSummary } from './types';
import { detailOf } from './GameDetail';
import type { CSSProperties } from 'react';

export function HomeLandscape({
  game,
  desktop = false,
  onPlay,
  onEdit,
}: {
  game: GameSummary;
  desktop?: boolean;
  onPlay?(): void;
  onEdit?(): void;
}) {
  const available = game.creationStatus !== 'creating' && game.creationStatus !== 'failed' && game.canPlay !== false;
  return (
    <div className="games-landscape-lead">
      <div className="games-landscape-copy">
        <h1>{game.title}</h1>
        {desktop ? (
          <>
            <div className="games-desktop-rule" aria-hidden="true" />
            <div className="games-desktop-tags">
              {detailOf(game)
                .tags.slice(0, 3)
                .map((tag) => (
                  <div key={tag.key} style={{ '--tag-color': tag.color } as CSSProperties}>
                    <span>
                      <Icon name={tag.key} />
                    </span>
                    {tag.label}
                  </div>
                ))}
            </div>
          </>
        ) : (
          <div className="games-landscape-tags">
            {gameTags(game)
              .slice(0, 2)
              .map((tag) => (
                <GlassTag key={tag}>{tag}</GlassTag>
              ))}
          </div>
        )}
        <div className="games-landscape-actions">
          {available && onPlay && (
            <GlassButton tone="go" size={desktop ? 'lg' : 'md'} onClick={onPlay}>
              Play
            </GlassButton>
          )}
          {available && game.canEdit !== false && onEdit && (
            <GlassButton tone="create" size={desktop ? 'lg' : 'md'} onClick={onEdit}>
              Edit
            </GlassButton>
          )}
        </div>
      </div>
      <GlassPane className="games-landscape-cover">
        <Cover game={game} hero eager showFallbackTitle={false} />
      </GlassPane>
    </div>
  );
}
