import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { CommandsInbox } from '../../features/commands-inbox/CommandsInbox';
import { openConversation } from '../../features/build-chat/conversation';
import { Icon } from '../../components/Icon';
import { Cover } from './Cover';
import { DisplayImage } from './DisplayImage';
import { Ambient } from './Ambient';
import { GameTrailer } from './GameTrailer';
import { splatMask } from './splatMask';
import showcaseRecords from './showcase-data.json';
import { gameGenres, gameTags, genreIcon, type GameSummary, type JobView } from './types';
import { jobLabel } from './Tile';
import { STATIC_STEPS } from '../new/options';

// Every game's trailer sits in Goblin Cellar's splatter frame.
const FRAME_SEED = 'goblin-cellar';

type DetailTag = { key: string; label: string; color: string };
type DetailStats = { played?: string; rating?: number; version?: string; plays?: string };

const curatedColors = new Map(
  showcaseRecords.flatMap((record) => record.displayTags.map((tag) => [tag.key, tag.color] as const)),
);

const genreKeys = new Set(STATIC_STEPS.genre.options.map(({ id }) => id));
const playModeKeys = new Set(['coop', 'versus', 'online', 'bots', 'pass']);

const tagPalette = ['red', 'orange', 'yellow', 'green', 'aqua', 'blue', 'purple'].map((name) => `var(--${name}-b)`);

function tagColor(key: string): string {
  const known = curatedColors.get(key);
  if (known) return known;
  const index = [...key].reduce((value, character) => (value * 31 + character.charCodeAt(0)) % tagPalette.length, 7);
  return tagPalette[index]!;
}

function formatCount(value: number): string {
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${Number((value / 1000).toFixed(1))}k`;
  return `${Number((value / 1_000_000).toFixed(1))}M`;
}

/** The detail view shows the same rows for every game; only where the data comes from differs. */
export function detailOf(game: GameSummary): { description?: string; tags: DetailTag[]; stats: DetailStats } {
  const curated = game.showcase;
  const publishedTags = gameTags(game);
  const showcaseOnly = game.id.startsWith('showcase:');
  const genres = new Set(gameGenres(game).map((name) => name.trim().toLowerCase()));
  // Solo and multiplayer lead, then genre, then the other play modes, then style; a tag whose icon is already
  // shown is dropped (#1287).
  const rank = ({ key, label }: DetailTag) =>
    key === 'solo'
      ? 0
      : key === 'party'
        ? 1
        : genreKeys.has(key) || genres.has(label.trim().toLowerCase())
          ? 2
          : playModeKeys.has(key)
            ? 3
            : 4;
  const ordered = (tags: DetailTag[]) =>
    [...tags]
      .sort((a, b) => rank(a) - rank(b))
      .filter((tag, index, all) => all.findIndex(({ key }) => key === tag.key) === index);
  return {
    description: game.tagline ?? curated?.tagline,
    tags: ordered(
      game.tags !== undefined || !curated
        ? publishedTags.map((name) => {
            const key = genreIcon(name);
            const label = name === name.toLowerCase() ? name.charAt(0).toUpperCase() + name.slice(1) : name;
            return { key, label, color: tagColor(key) };
          })
        : curated.displayTags.map(({ key, label, color }) => ({
            key: label.toLowerCase() === 'multiplayer' ? 'party' : key,
            label,
            color,
          })),
    ),
    stats: {
      played: showcaseOnly ? curated?.played || undefined : undefined,
      rating: showcaseOnly ? (curated?.rating ?? undefined) : undefined,
      version: game.stats?.version ?? (showcaseOnly ? curated?.version || undefined : undefined),
      plays:
        game.stats?.plays === undefined
          ? showcaseOnly
            ? curated?.plays || undefined
            : undefined
          : formatCount(game.stats.plays),
    },
  };
}

export function GameDetail({
  game,
  job,
  onPlay,
  onEdit,
  editLoading = false,
  onAccess,
  onPublish,
  onVersions,
  onActivity,
  onRelease,
  onComingSoon,
  releasePending,
  releaseError,
  onClose,
  sharedCover,
  onInitialContentSettled,
  initialContentKey,
}: {
  game: GameSummary;
  job?: JobView;
  sharedCover?: boolean;
  onPlay(): void;
  onEdit?(): void;
  editLoading?: boolean;
  onAccess?(): void;
  onPublish?(): void;
  onVersions?(): void;
  onActivity?(): void;
  onRelease?(): void;
  onComingSoon?(): void;
  releasePending?: boolean;
  releaseError?: boolean;
  onInitialContentSettled?(): void;
  initialContentKey?: string;
  onClose(): void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const starId = useId();
  const [mask, setMask] = useState<string>();
  const { description, tags, stats } = detailOf(game);
  const hasStats = Object.values(stats).some((value) => value !== undefined);
  useLayoutEffect(() => close.current?.focus({ preventScroll: true }), [game.id]);
  useEffect(() => {
    let active = true;
    void splatMask(FRAME_SEED).then((value) => {
      if (active) setMask(value);
    });
    return () => {
      active = false;
    };
  }, []);
  return (
    <section
      className="games-spotlight"
      aria-live="polite"
      aria-label={`${game.title} spotlight`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <Ambient game={game} />
      <button ref={close} type="button" className="games-close" aria-label="Close game" onClick={onClose}>
        <Icon name="close" />
      </button>
      <div className="games-spotlight-copy">
        <h1>{game.title}</h1>
        {description && <p className="games-tagline">{description}</p>}
        {job && <p className="games-spotlight-job">{jobLabel(job)}</p>}
        {!game.id.startsWith('showcase:') && (
          <CommandsInbox
            gameId={game.id}
            slug={game.slug}
            onOpenJob={openConversation}
            onInitialSettled={onInitialContentSettled}
            initialSelectionKey={initialContentKey}
          />
        )}
        {tags.length > 0 && (
          <ul className="games-detail-tags" aria-label="Tags">
            {tags.map((tag, index) => (
              <li key={`${tag.key}:${index}`} style={{ '--tag-color': tag.color } as CSSProperties}>
                <span>
                  <Icon name={tag.key} />
                </span>
                {tag.label}
              </li>
            ))}
          </ul>
        )}
        {hasStats && (
          <dl className="games-detail-stats">
            {stats.played && (
              <div>
                <dt>Time played</dt>
                <dd>{stats.played}</dd>
              </div>
            )}
            {stats.rating !== undefined && (
              <div>
                <dt>Rating</dt>
                <dd className="games-detail-stars" aria-label={`${stats.rating} out of 5`}>
                  {Array.from({ length: 5 }, (_, index) => {
                    const fill = Math.max(0, Math.min(1, stats.rating! - index)) * 100;
                    const id = `${starId}-${index}`;
                    return (
                      <svg key={id} viewBox="0 0 24 24" aria-hidden="true">
                        <defs>
                          <linearGradient id={id}>
                            <stop offset={`${fill}%`} stopColor="var(--yellow-b)" />
                            <stop offset={`${fill}%`} stopColor="var(--rating-empty)" />
                          </linearGradient>
                        </defs>
                        <path
                          d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"
                          fill={`url(#${id})`}
                        />
                      </svg>
                    );
                  })}
                  <small>{stats.rating}</small>
                </dd>
              </div>
            )}
            {stats.version && (
              <div>
                <dt>Version</dt>
                <dd>v{stats.version}</dd>
              </div>
            )}
            {stats.plays && (
              <div>
                <dt>Plays</dt>
                <dd>{stats.plays}</dd>
              </div>
            )}
          </dl>
        )}
        <div className={`games-spotlight-actions${game.canManageAccess ? ' games-owner-primary' : ''}`}>
          <button
            type="button"
            className="tap-primary games-play"
            aria-label={`Play ${game.title}`}
            onClick={onPlay}
            disabled={editLoading || game.canPlay === false}
          >
            {game.canManageAccess ? 'Play' : '▶'}
          </button>
          {onEdit && game.canEdit !== false && (
            <button
              type="button"
              className="tap-primary games-edit"
              aria-label={`Edit ${game.title}`}
              onClick={onEdit}
              disabled={editLoading}
              aria-busy={editLoading}
            >
              {game.canManageAccess ? 'Edit' : <Icon name="pencil" />}
            </button>
          )}
          {game.releaseState === 'coming_soon' && game.canManageRelease && onRelease && (
            <button
              type="button"
              className="tap-secondary"
              onClick={onRelease}
              disabled={editLoading || releasePending}
            >
              Release
            </button>
          )}
          {game.releaseState === 'released' && game.canManageRelease && onComingSoon && (
            <button
              type="button"
              className="tap-secondary"
              onClick={onComingSoon}
              disabled={editLoading || releasePending}
            >
              Coming Soon
            </button>
          )}
          {releaseError && <p role="alert">Couldn’t change the release state. Try again.</p>}
        </div>
        {game.canManageAccess && onAccess && (
          <div className="games-owner-actions">
            {[
              { label: 'Publish', action: onPublish, path: 'M12 15V4M7 9l5-5 5 5M5 20h14' },
              { label: 'Versions', action: onVersions, path: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5' },
              { label: 'Activity', action: onActivity, path: 'M3 12h4l3-7 4 14 3-7h4' },
            ].map(
              ({ label, action, path }) =>
                action && (
                  <button
                    type="button"
                    className="games-access-tile"
                    onClick={action}
                    disabled={editLoading}
                    key={label}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="22"
                      height="22"
                      fill="none"
                      stroke={label === 'Activity' ? 'var(--purple-b)' : 'currentColor'}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d={path} />
                    </svg>
                    <span>{label}</span>
                  </button>
                ),
            )}
            <button type="button" className="games-access-tile" onClick={onAccess} disabled={editLoading}>
              <svg
                viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="9" cy="8" r="3.5" />
                <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c1.8.8 3 2.9 3 5.7" />
              </svg>
              <span>Access</span>
            </button>
          </div>
        )}
      </div>
      <div
        className="games-spotlight-media"
        data-splat={Boolean(mask)}
        style={mask ? { maskImage: `url(${mask})`, WebkitMaskImage: `url(${mask})` } : undefined}
      >
        <span className="game-cover">
          {sharedCover ? (
            <span data-cover-slot />
          ) : game.trailerUrl ? (
            <GameTrailer game={game} />
          ) : (
            <Cover game={game} hero />
          )}
          {!game.trailerUrl && game.logoUrl && (
            <DisplayImage
              className="game-logo"
              src={game.logoUrl}
              image={game.logoImage}
              sizes="(max-width: 600px) 80vw, 560px"
              priority
              keepShown
            />
          )}
        </span>
      </div>
    </section>
  );
}
