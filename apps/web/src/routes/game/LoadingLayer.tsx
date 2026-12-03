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
  load,
  firstFrame,
  metadataReady = true,
}: {
  game: LoadingGame;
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
          <ResponsiveLoadingArt urls={game.loadingUrls} images={game.loadingImages} fill />
          <ResponsiveLoadingArt urls={game.loadingUrls} images={game.loadingImages} onStatus={setArtStatus} />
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

function ResponsiveLoadingArt({
  urls,
  images,
  onStatus,
  fill = false,
}: {
  urls: NonNullable<LoadingGame['loadingUrls']>;
  images?: LoadingGame['loadingImages'];
  onStatus?: (status: 'ready' | 'error') => void;
  fill?: boolean;
}) {
  const portrait = urls.portrait ? images?.portrait : images?.landscape;
  const set = (image: DisplayImage, format: 'avif' | 'webp' | 'png') =>
    image.sources[format].map(({ path, width }) => `${path} ${width}w`).join(', ');
  return (
    <picture className={fill ? 'game-loading-art-fill' : 'game-loading-art'} aria-hidden="true">
      {images ? (
        (['avif', 'webp', 'png'] as const).map((format) => (
          <source
            key={`l-${format}`}
            media="(orientation: landscape)"
            type={`image/${format}`}
            srcSet={set(images.landscape, format)}
            sizes="100vw"
          />
        ))
      ) : (
        <source media="(orientation: landscape)" srcSet={urls.landscape} />
      )}
      {portrait &&
        (['avif', 'webp'] as const).map((format) => (
          <source key={`p-${format}`} type={`image/${format}`} srcSet={set(portrait, format)} sizes="100vw" />
        ))}
      <img
        src={urls.portrait ?? urls.landscape}
        srcSet={portrait ? set(portrait, 'png') : undefined}
        sizes={portrait ? '100vw' : undefined}
        alt=""
        fetchPriority={fill ? undefined : 'high'}
        onLoad={() => onStatus?.('ready')}
        onError={() => onStatus?.('error')}
      />
    </picture>
  );
}
