import type { GameSummary } from './types';
import { DisplayImage } from './DisplayImage';
import { ShowcaseCover } from './ShowcaseCover';

type CoverGame = Pick<
  GameSummary,
  'title' | 'logoInArt' | 'coverUrl' | 'coverImage' | 'logoUrl' | 'showcase' | 'slotImages'
>;

export function Cover({ game, hero = false, eager = false }: { game: CoverGame; hero?: boolean; eager?: boolean }) {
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
        parallaxArt
      />
    );
  }

  if (game.showcase)
    return <ShowcaseCover id={game.showcase.id} title={game.logoUrl || game.logoInArt ? '' : game.title} hero={hero} />;

  return (
    <div className="game-cover-placeholder" aria-hidden="true">
      {!game.logoInArt && !game.logoUrl && <span>{game.title}</span>}
    </div>
  );
}
