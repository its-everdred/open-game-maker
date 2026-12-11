import { useQuery } from '@tanstack/react-query';
import type { ResourceAdminContexts, ResourceContexts } from '@ogm/contracts/browser';
import { GlassWorkCard } from '../../components/glass';
import { api, ApiError } from '../../lib/api/client';
import { useSession } from '../../lib/api/session';
import { SettingsPage } from '../../routes/settings/SettingsPage';
import { ResourceAdminDetails } from './ResourceAdminDetails';
import { ResourceBalances } from './ResourceBalances';
import { ResourceSettings, ResourcesError } from './ResourceSettings';
import { GameUsage, GameWork, Share } from './ResourceWork';
import './energy.css';

type GameContext = { kind: 'games' } | { kind: 'editor'; gameId: string };
export type ResourcesContext = GameContext | { kind: 'admin' } | { kind: 'settings' };

export function EnergyScreen({
  context = { kind: 'settings' },
  back = '/settings',
}: {
  context?: ResourcesContext;
  back?: string | -1;
}) {
  return (
    <SettingsPage title="Resources" back={back} replaceBack={context.kind !== 'settings'}>
      {context.kind === 'admin' ? (
        <AdminResources />
      ) : context.kind === 'settings' ? (
        <SettingsResources />
      ) : (
        <MemberResources context={context} />
      )}
    </SettingsPage>
  );
}

function useResources<Payload>(path: string) {
  const { data: session } = useSession();
  const query = useQuery({
    queryKey: ['resource-contexts', path, session?.user.id, session?.session?.id],
    queryFn: ({ signal }) => api<Payload>(path, { signal }),
    refetchInterval: 60_000,
    retry: false,
  });
  const lostAccess = query.error instanceof ApiError && [401, 403, 404].includes(query.error.status);
  return { ...query, data: lostAccess ? undefined : query.data };
}

function SettingsResources() {
  const resources = useResources<ResourceContexts>('/energy/resources');
  return (
    <div className="resource-layout">
      {resources.isPending ? (
        <p>Loading…</p>
      ) : resources.data ? (
        <ResourceBalances meters={resources.data.meters} refreshFailed={resources.isRefetchError} />
      ) : (
        <ResourcesError error={resources.error} />
      )}
      <section className="resource-list" aria-label="Resource settings">
        <ResourceSettings showStatus={Boolean(resources.data)} />
      </section>
    </div>
  );
}

function MemberResources({ context }: { context: GameContext }) {
  const path =
    context.kind === 'editor' ? `/energy/resources/games/${encodeURIComponent(context.gameId)}` : '/energy/resources';
  const resources = useResources<ResourceContexts>(path);
  if (resources.isPending) return <p>Loading…</p>;
  if (!resources.data) return <ResourcesError error={resources.error} />;
  const { meters, games, attribution } = resources.data;
  const game = context.kind === 'editor' ? games[0] : undefined;
  return (
    <div className="resource-layout">
      <ResourceBalances meters={meters} refreshFailed={resources.isRefetchError} />
      <section className="resource-list" aria-label={game?.title ?? 'Resource details'}>
        <h2 className="resource-context-title">{game?.title ?? (context.kind === 'games' ? 'Games' : 'Game usage')}</h2>
        <Attribution attribution={attribution} />
        {context.kind === 'games' ? (
          <GameUsage games={games} period={attribution.minerals} />
        ) : game ? (
          <GameWork key={game.id} game={game} period={attribution.minerals} />
        ) : (
          <p>No resource activity for this game</p>
        )}
      </section>
    </div>
  );
}

function AdminResources() {
  const resources = useResources<ResourceAdminContexts>('/energy/resources/admin');
  if (resources.isPending) return <p>Loading…</p>;
  if (!resources.data) return <ResourcesError error={resources.error} />;
  const { meters, players, assets, attribution } = resources.data;
  const { mineralsPercent, gasPercent } = attribution.unassigned;
  return (
    <div className="resource-layout">
      <ResourceBalances meters={meters} refreshFailed={resources.isRefetchError} />
      <section className="resource-list" aria-label="Resource details">
        <Attribution attribution={attribution} />
        <ResourceAdminDetails
          players={players}
          assets={assets}
          unassigned={
            mineralsPercent || gasPercent ? (
              <GlassWorkCard title="Unassigned usage" metrics={<Share {...attribution.unassigned} />} />
            ) : null
          }
        />
      </section>
    </div>
  );
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function Attribution({ attribution }: { attribution: ResourceContexts['attribution'] }) {
  const minerals = attribution.minerals.basis === 'estimate';
  const gas = attribution.gas.basis === 'estimate';
  if (!minerals && !gas) return null;
  return (
    <small className="resource-share-note">
      {minerals &&
        `Estimated shares of recorded Minerals use, ${day(attribution.minerals.startsAt)}–${day(attribution.minerals.resetsAt)}.`}
      {minerals && gas && ' '}
      {gas && 'Estimated shares of recorded Gas use.'}
    </small>
  );
}
