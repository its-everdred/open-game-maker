import { useEffect, useState } from 'react';

import type { GameFrameState } from '../../features/editor/frame';
import { Cover } from '../games/Cover';
import { DisplayImage as ResponsiveImage } from '../games/DisplayImage';
import type { DisplayImage } from '../games/types';

type LoadingGame = {
  familyId: string;
  title: string;
  coverUrl?: string | null;
  logoUrl?: string | null;
  logoInArt?: boolean;
  loadingUrls?: { portrait?: string; landscape: string };
  loadingImages?: { portrait?: DisplayImage; landscape: DisplayImage };
  coverImage?: DisplayImage | null;
  logoImage?: DisplayImage | null;
};
type LayerPhase = 'visible' | 'leaving' | 'removed';

const FADE_MS = 220;

export function LoadingLayer({
  game,
  gameId,
  buildId,
  load,
  firstFrame,
  metadataReady = true,
}: {
  game: LoadingGame;
  gameId?: string;
  buildId?: string;
  load?: GameFrameState['load'];
  firstFrame?: boolean;
  metadataReady?: boolean;
}) {
  const done = load?.done === true && firstFrame === true;
  const [phase, setPhase] = useState<LayerPhase>('visible');
  const [painted, setPainted] = useState(false);
  const [artStatus, setArtStatus] = useState<'pending' | 'ready' | 'error'>('pending');
  const artKey = `${game.loadingUrls?.portrait ?? ''}|${game.loadingUrls?.landscape ?? ''}`;
  const [currentArtKey, setCurrentArtKey] = useState(artKey);
  if (currentArtKey !== artKey) {
    setCurrentArtKey(artKey);
    setArtStatus('pending');
  }
  const neutral = !metadataReady || (!!game.loadingUrls && (currentArtKey !== artKey || artStatus === 'pending'));

  useEffect(() => {
    if (!done) {
      setPainted(false);
      return;
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setPainted(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [done]);

  useEffect(() => {
    if (!done || !painted) {
      if (phase === 'removed' || phase === 'leaving') setPhase('visible');
      return;
    }
    if (phase === 'visible') {
      if (prefersReducedMotion()) setPhase('removed');
      else setPhase('leaving');
      return;
    }
    if (phase !== 'leaving') return;
    const timer = setTimeout(() => setPhase('removed'), FADE_MS);
    return () => clearTimeout(timer);
  }, [done, painted, phase]);

  if (done && phase === 'removed') return null;

  const percent =
    load === undefined || load.total <= 0 ? 0 : Math.round(Math.min(1, Math.max(0, load.loaded / load.total)) * 100);
  return (
    <div
      className={`game-loading-layer${neutral ? ' is-neutral' : ''}${done && phase === 'leaving' ? ' is-done' : ''}`}
    >
      <div className="game-loading-cover">
        <Cover game={game} />
      </div>
      {game.loadingUrls && (
        <>
          <ResponsiveLoadingArt
            urls={game.loadingUrls}
            images={game.loadingImages}
            gameId={gameId}
            buildId={buildId}
            fill
          />
          <ResponsiveLoadingArt
            urls={game.loadingUrls}
            images={game.loadingImages}
            gameId={gameId}
            buildId={buildId}
            onStatus={setArtStatus}
          />
        </>
      )}
      <div className="game-loading-glass">
        {!game.logoInArt && game.logoUrl ? (
          <div className="game-loading-logo-area">
            <ResponsiveImage
              className="game-loading-logo"
              src={game.logoUrl}
              image={game.logoImage}
              sizes="(max-width: 600px) 80vw, 560px"
              priority
            />
          </div>
        ) : null}
        <div
          className="game-loading-progress"
          role="progressbar"
          aria-label="Loading"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
      </div>
    </div>
  );
}

function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

// Older builds can have only the original, multi-megabyte PNG. The authenticated media proxy bounds that fallback.
function fallbackUrl(path: string, gameId?: string, buildId?: string): string | undefined {
  try {
    const url = new URL(path, window.location.origin);
    if (
      url.origin === window.location.origin &&
      url.pathname.startsWith('/api/v1/artifacts/media/d/') &&
      url.pathname.endsWith('.png')
    ) {
      url.searchParams.set('loadingPreview', '1');
      return `${url.pathname}${url.search}`;
    }
    const gamesOrigin = new URL(import.meta.env.VITE_GAMES_ORIGIN ?? 'http://127.0.0.1:10000').origin;
    if (url.origin !== gamesOrigin) return undefined;
    const scoped =
      /^\/(?:g\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)|d\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)\/[A-Za-z0-9_-]+)\/((?:media\/[A-Za-z0-9_./-]+|a\/[a-f0-9]{64})\.png)$/u.exec(
        url.pathname,
      );
    const shared = /^\/a\/([a-f0-9]{64}\.png)$/u.exec(url.pathname);
    const game = scoped?.[1] ?? scoped?.[3] ?? (shared ? gameId : undefined);
    const build = scoped?.[2] ?? scoped?.[4] ?? (shared ? buildId : undefined);
    const file = scoped?.[5] ?? (shared ? `a/${shared[1]}` : undefined);
    if (!game || !build || !file || file.split('/').some((part) => part === '.' || part === '..')) return undefined;
    return `/api/v1/artifacts/media/d/${encodeURIComponent(game)}/${encodeURIComponent(build)}/${file}?loadingPreview=1`;
  } catch {
    return undefined;
  }
}

const EMPTY_ART = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';

function ResponsiveLoadingArt({
  urls,
  images,
  gameId,
  buildId,
  onStatus,
  fill = false,
}: {
  urls: NonNullable<LoadingGame['loadingUrls']>;
  images?: LoadingGame['loadingImages'];
  gameId?: string;
  buildId?: string;
  onStatus?: (status: 'ready' | 'error') => void;
  fill?: boolean;
}) {
  const portrait = urls.portrait ? images?.portrait : images?.landscape;
  const set = (image: DisplayImage, format: 'avif' | 'webp') =>
    image.sources[format].map(({ path, width }) => `${path} ${width}w`).join(', ');
  const fallback = fallbackUrl(urls.portrait ?? urls.landscape, gameId, buildId) ?? EMPTY_ART;
  const landscapeFallback = fallbackUrl(urls.landscape, gameId, buildId);
  return (
    <picture className={fill ? 'game-loading-art-fill' : 'game-loading-art'} aria-hidden="true">
      {images &&
        (['avif', 'webp'] as const).map((format) => (
          <source
            key={`l-${format}`}
            media="(orientation: landscape)"
            type={`image/${format}`}
            srcSet={set(images.landscape, format)}
            sizes="100vw"
          />
        ))}
      {landscapeFallback && <source media="(orientation: landscape)" type="image/png" srcSet={landscapeFallback} />}
      {portrait &&
        (['avif', 'webp'] as const).map((format) => (
          <source key={`p-${format}`} type={`image/${format}`} srcSet={set(portrait, format)} sizes="100vw" />
        ))}
      <img
        src={fallback}
        alt=""
        fetchPriority={fill ? undefined : 'high'}
        onLoad={() => onStatus?.('ready')}
        onError={() => onStatus?.('error')}
      />
    </picture>
  );
}
