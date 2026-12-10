import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';

import { Icon } from '../../../components/Icon';
import { api, ApiError } from '../../../lib/api/client';

type Variants = {
  forkedFrom: { id: string; title: string } | null;
  forkReleaseId: string | null;
  variants: Array<{ id: string; title: string; creatorName: string; published: boolean; mine: boolean }>;
};

const gamePath = (gameId: string) => `/g/${encodeURIComponent(gameId)}`;

/** The game this one was copied from, the published copies of it, and making your own copy. */
export function VariantsTool({ gameId, onNavigate }: { gameId: string; onNavigate?(): void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const variants = useQuery({
    queryKey: ['game', gameId, 'variants'],
    queryFn: () => api<Variants>(`/games/${encodeURIComponent(gameId)}/variants`),
  });
  const fork = useMutation({
    mutationFn: (releaseId: string) =>
      api<{ game: { id: string } }>(`/games/${encodeURIComponent(gameId)}/fork`, {
        method: 'POST',
        json: { releaseId, visibility: 'private' },
      }),
    onSuccess: async ({ game }) => {
      await queryClient.invalidateQueries({ queryKey: ['games'] });
      onNavigate?.();
      navigate(`${gamePath(game.id)}?mode=edit`);
    },
  });
  const data = variants.data;
  const empty = data && !data.forkedFrom && data.variants.length === 0 && !data.forkReleaseId;
  return (
    <>
      {variants.isPending ? <p className="mf-note">Loading…</p> : null}
      {variants.isError ? <p role="alert">Variants unavailable</p> : null}
      {empty ? <p className="mf-note">No variants yet</p> : null}
      {data && (data.forkedFrom || data.variants.length > 0) ? (
        <div className="mf-rows">
          {data.forkedFrom ? (
            <Link className="mf-act" to={gamePath(data.forkedFrom.id)} onClick={onNavigate}>
              <Icon name="games" />
              <span className="mf-grow">
                {data.forkedFrom.title}
                <small className="mf-sub">Original</small>
              </span>
            </Link>
          ) : null}
          {data.variants.map((variant) => (
            <Link key={variant.id} className="mf-act" to={`${gamePath(variant.id)}?mode=play`} onClick={onNavigate}>
              <Icon name="play" />
              <span className="mf-grow">
                {variant.title}
                <small className="mf-sub">
                  {variant.published ? variant.creatorName : `${variant.creatorName} · Not published`}
                </small>
              </span>
            </Link>
          ))}
        </div>
      ) : null}
      {data?.forkReleaseId ? (
        <div className="mf-rows">
          <button
            type="button"
            className="mf-act"
            disabled={fork.isPending}
            onClick={() => fork.mutate(data.forkReleaseId!)}
          >
            <Icon name="fork" />
            <span className="mf-grow">{fork.isPending ? 'Making your version…' : 'Make my own version'}</span>
          </button>
        </div>
      ) : null}
      {fork.isError ? (
        <p role="alert">
          {fork.error instanceof ApiError && fork.error.status === 422
            ? 'This game uses assets that can’t be copied'
            : 'Couldn’t make your version'}
        </p>
      ) : null}
    </>
  );
}
