import { useQuery } from '@tanstack/react-query';
import type { DesignDoc } from '@ogm/contracts';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';

import { mountGameFrame, type GameFrameController, type GameFrameState } from '../../features/editor/frame';
import { api } from '../../lib/api/client';
import { PlatformHud } from '../game/PlatformHud';
import { FreshSignIn, needsFreshSignIn } from '../admin/AdminError';
import { useEarlyAwayHold } from '../game/away-pause';
import { playLinkDenial } from '../play/api';
import '../../features/commands-inbox/review-deck.css';
import '../games/games.css';
import '../slice/slice.css';

type LiveAccess = { gameId: string; accessId: string; version: string; design: { rev: number; doc: DesignDoc } };

function liveAwayKey(slug: string, ticket: string): string {
  return `ogm.live.away.${encodeURIComponent(slug)}.${encodeURIComponent(ticket)}`;
}

function liveAwayStored(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function storeLiveAway(key: string, away: boolean): void {
  try {
    if (away) sessionStorage.setItem(key, '1');
    else sessionStorage.removeItem(key);
  } catch {
    // The in-memory hold still pauses when storage is unavailable.
  }
}

export function LiveScreen() {
  const { slug = '', ticket = '' } = useParams();
  return <LiveGame key={`${slug}\n${ticket}`} slug={slug} ticket={ticket} />;
}

function LiveGame({ slug, ticket }: { slug: string; ticket: string }) {
  const [search] = useSearchParams();
  const scenario = search.get('scenario')?.trim();
  const game = useQuery({
    queryKey: ['live-resolve', slug, ticket],
    queryFn: async () =>
      (
        await api<{ game: { id: string } }>(
          `/games/live-resolve/${encodeURIComponent(slug)}/${encodeURIComponent(ticket)}`,
        )
      ).game,
    enabled: Boolean(slug && ticket),
    retry: false,
  });
  const access = useQuery({
    queryKey: ['live-access', game.data?.id, ticket],
    queryFn: () => api<LiveAccess>(`/games/${encodeURIComponent(game.data!.id)}/live/${encodeURIComponent(ticket)}`),
    enabled: !!game.data?.id && !!ticket,
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<GameFrameState['bridgeState']>('connecting');
  const [frame, setFrame] = useState<GameFrameController>();
  const awayKey = liveAwayKey(slug, ticket);
  const [paused, setPaused] = useState(() => liveAwayStored(awayKey));
  const awayHold = useRef(paused);
  const menuResumePending = useRef(false);
  // A cached capability points at an earlier generation. Wait for the fresh lookup on each visit.
  const live = access.isFetching || access.isError ? undefined : access.data;
  const comingSoon = [game.error, access.error].some((error) => playLinkDenial(error) === 'coming_soon');
  useEarlyAwayHold(Boolean(slug && ticket), '', awayHold, () => {
    storeLiveAway(awayKey, true);
    frame?.pause();
    setPaused(true);
  });
  useEffect(() => {
    if (!container.current || !live) return;
    const frame = mountGameFrame({
      container: container.current,
      gamesOrigin: import.meta.env.VITE_GAMES_ORIGIN ?? 'http://127.0.0.1:10000',
      gameId: live.gameId,
      buildId: live.accessId,
      live: true,
      liveVersion: live.version,
      mode: 'play',
      design: live.design,
      params: scenario ? { scenario } : {},
      startupRestore: async () => undefined,
      resumeAfterStartup: () => !awayHold.current,
      onState: (next) => setState(next.bridgeState),
      onPauseRequest: () => {
        menuResumePending.current = true;
        awayHold.current = true;
        frame.pause();
        setPaused(true);
      },
    });
    if (awayHold.current) frame.pause();
    setFrame(frame);
    return () => {
      menuResumePending.current = false;
      frame.dispose();
      setFrame(undefined);
      setPaused(awayHold.current);
    };
  }, [live, scenario]);
  useEffect(() => {
    if (state === 'ready' && awayHold.current) frame?.pause();
  }, [frame, state]);
  return (
    <main className="slice-screen review-deck-playable">
      <div className="review-deck-playable-frame" ref={container} />
      {frame && live ? (
        <PlatformHud
          build="draft"
          frame={frame}
          gameId={live.gameId}
          saveContext={{ branch: 'main', buildId: live.accessId }}
          saves={false}
          open={paused}
          paused={paused}
          onResume={() => {
            if (menuResumePending.current) frame.menuResume?.();
            menuResumePending.current = false;
            awayHold.current = false;
            storeLiveAway(awayKey, false);
            setPaused(false);
          }}
        />
      ) : null}
      {game.isError || access.isError || state === 'error' ? (
        <div className="review-deck-playable-state slice-screen-state" role="status">
          {needsFreshSignIn(game.error) || needsFreshSignIn(access.error) ? (
            <FreshSignIn />
          ) : comingSoon ? (
            <span className="game-new-badge live-coming-soon">Coming soon</span>
          ) : (
            'The game did not load.'
          )}
        </div>
      ) : null}
    </main>
  );
}
