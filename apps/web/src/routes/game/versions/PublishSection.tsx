import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import type { Build } from '@ogm/contracts/browser';

import { GlassSwitch } from '../../../components/glass/Glass';
import { getGame } from '../../../features/editor/api';
import { api } from '../../../lib/api/client';
import { PublishDialog } from '../releases/PublishDialog';
import { publishableBuild, type VersionBranch } from './rules';

// Publish lives inside Versions (#1639, Kevin 2026-11-29): publish main's latest build, the "Coming soon" card on
// home (the owner's release toggle, once a greyed button under Play), and the release history with roll back.
export function PublishSection({
  gameId,
  main,
  builds,
  readOnly,
}: {
  gameId: string;
  main?: VersionBranch;
  builds: Build[];
  readOnly: boolean;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const game = useQuery({ queryKey: ['game', gameId], queryFn: () => getGame(gameId), enabled: gameId !== '' });
  const [publishing, setPublishing] = useState<string>();
  const release = useMutation({
    mutationFn: (releaseState: 'released' | 'coming_soon') =>
      api(`/games/${encodeURIComponent(gameId)}`, {
        method: 'PATCH',
        json: { releaseState, preserveVisibility: true },
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['game', gameId] }),
        queryClient.invalidateQueries({ queryKey: ['games'] }),
      ]),
  });
  const eligible = main ? publishableBuild(main, builds) : undefined;
  const comingSoon = game.data?.releaseState === 'coming_soon';
  const releasesPath = `/g/${encodeURIComponent(gameId)}/releases`;
  return (
    <section className="version-publish" aria-labelledby="version-publish-title">
      <h2 id="version-publish-title">Publish</h2>
      <div className="version-publish-rows">
        <button
          className="tap-primary version-publish-go"
          type="button"
          disabled={readOnly || eligible === undefined || game.data === undefined}
          onClick={() => setPublishing(eligible?.id)}
        >
          Publish
        </button>
        {game.data?.canManageRelease ? (
          <div className="version-publish-row">
            <span className="version-publish-soon">Coming soon</span>
            <span>Card on home</span>
            <GlassSwitch
              aria-label="Coming soon card"
              checked={comingSoon}
              disabled={readOnly || release.isPending}
              onCheckedChange={(on) => release.mutate(on ? 'coming_soon' : 'released')}
            />
          </div>
        ) : null}
        <button className="version-publish-row" type="button" onClick={() => navigate(releasesPath)}>
          <span>Releases</span>
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
      {release.isError ? <p role="alert">Couldn’t change the Coming soon card. Try again.</p> : null}
      {publishing && game.data ? (
        <PublishDialog
          gameId={gameId}
          buildId={publishing}
          publicRepo={game.data.repoVisibility === 'public'}
          onPublished={() => {
            setPublishing(undefined);
            navigate(releasesPath);
          }}
          onClose={() => setPublishing(undefined)}
        />
      ) : null}
    </section>
  );
}
