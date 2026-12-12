import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { CatalogueIcon, GlassButton, GlassMenuItem, GlassOrb, GlassPane } from '../../components/glass';
import { PreviewIcon } from '../../components/glass/catalogue/PreviewIcon';
import { audioSource, cataloguePage, type Query } from './api';

export function duration(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return '';
  const whole = Math.max(1, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

type Player = { playing: string | null; toggle(id: string, url: string): void };

/** Sound effect and music packs that expand in place into their sounds or songs. */
export function AudioPacks({
  query,
  icon,
  packs,
  expanded,
  onToggle,
  detailSearch,
}: {
  query: Query;
  icon: string;
  packs: { id: string; title: string; count: number }[];
  expanded: string | null;
  onToggle(id: string): void;
  detailSearch: string;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const player: Player = {
    playing,
    toggle(id, url) {
      audio.current ??= new Audio();
      const element = audio.current;
      element.onended = () => setPlaying(null);
      if (playing === id) {
        element.pause();
        setPlaying(null);
        return;
      }
      element.src = url;
      setPlaying(id);
      element.play().catch(() => setPlaying((current) => (current === id ? null : current)));
    },
  };
  return (
    <ul className="audio-packs">
      {packs.map((pack) => (
        <li key={pack.id}>
          <GlassPane card className="audio-pack">
            <GlassMenuItem
              className="audio-pack-head"
              aria-expanded={expanded === pack.id}
              onClick={() => onToggle(pack.id)}
            >
              <CatalogueIcon name={icon} />
              <span className="audio-pack-title">{pack.title}</span>
              <span className="audio-pack-count">{pack.count}</span>
            </GlassMenuItem>
            {expanded === pack.id && (
              <PackTracks filters={{ ...query, pack: pack.id }} player={player} detailSearch={detailSearch} />
            )}
          </GlassPane>
        </li>
      ))}
    </ul>
  );
}

function PackTracks({ filters, player, detailSearch }: { filters: Query; player: Player; detailSearch: string }) {
  const sentinel = useRef<HTMLLIElement>(null);
  const from = (useLocation().state as { from?: string } | null)?.from;
  const tracks = useInfiniteQuery({
    queryKey: ['catalogue', filters],
    queryFn: ({ pageParam, signal }) => cataloguePage(filters, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    refetchOnWindowFocus: false,
  });
  const { fetchNextPage } = tracks;
  const canFetch = tracks.hasNextPage && !tracks.isFetching && !tracks.isFetchNextPageError;
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !canFetch || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void fetchNextPage({ cancelRefetch: false });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [canFetch, fetchNextPage]);
  if (tracks.isError && !tracks.isFetchNextPageError)
    return (
      <p role="alert" className="audio-pack-note">
        Could not load this pack.
      </p>
    );
  const items = (tracks.data?.pages.flatMap((page) => page.assets) ?? []).filter(
    (asset) => asset.cardType !== 'collection',
  );
  return (
    <ul className="audio-tracks" aria-busy={tracks.isFetching}>
      {items.map((asset) => {
        const url = audioSource(asset);
        const on = player.playing === asset.id;
        return (
          <li key={asset.id} className="audio-track">
            <GlassOrb
              className="audio-track-play"
              aria-label={`${on ? 'Pause' : 'Play'} ${asset.title}`}
              aria-pressed={on}
              disabled={!url}
              onClick={() => url && player.toggle(asset.id, url)}
            >
              <PreviewIcon name={on ? 'pause' : 'play'} />
            </GlassOrb>
            <Link
              className="audio-track-name"
              to={`/all/catalogue/asset/${encodeURIComponent(asset.id)}${detailSearch}`}
              state={{ from, catalogue: true }}
            >
              {asset.title}
            </Link>
            <span className="audio-track-time">{duration(asset.durationSeconds)}</span>
            {!!asset.tags?.length && (
              <span className="audio-track-tags">
                {asset.tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </span>
            )}
          </li>
        );
      })}
      {tracks.isFetchNextPageError && (
        <li>
          <GlassButton size="sm" onClick={() => void tracks.refetch()}>
            Retry
          </GlassButton>
        </li>
      )}
      <li ref={sentinel} aria-hidden="true" />
    </ul>
  );
}
