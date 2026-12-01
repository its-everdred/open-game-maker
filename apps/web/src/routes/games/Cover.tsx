import type { GameSummary } from './types';
import { DisplayImage } from './DisplayImage';
import { ShowcaseCover } from './ShowcaseCover';

type CoverGame = Pick<GameSummary, 'title' | 'coverUrl' | 'coverImage' | 'logoUrl' | 'showcase' | 'slotImages'>;

export function Cover({
  game,
  hero = false,
  eager = false,
  showFallbackTitle = true,
}: {
  game: CoverGame;
  hero?: boolean;
  eager?: boolean;
  showFallbackTitle?: boolean;
}) {
  if (game.coverUrl) {
    return (
      <DisplayImage
        className="game-cover-image"
        src={game.coverUrl}
        image={game.coverImage}
        variants={game.slotImages?.tile}
        sizes={
          hero
            ? '(max-width: 600px) 85vw, (max-width: 1000px) 50vw, 640px'
            : '(max-width: 600px) 45vw, (max-width: 1000px) 25vw, 240px'
        }
        priority={hero || eager}
        placeholder
        keepShown
      />
    );
  }

  if (game.showcase)
    return (
      <ShowcaseCover id={game.showcase.id} title={game.logoUrl || !showFallbackTitle ? '' : game.title} hero={hero} />
    );

  return (
    <div className="game-cover-placeholder" aria-hidden="true">
      {showFallbackTitle && !game.logoUrl && <span>{game.title}</span>}
    </div>
  );
}
