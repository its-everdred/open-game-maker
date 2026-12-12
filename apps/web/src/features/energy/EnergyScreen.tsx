import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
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
type Back = string | -1;

export function EnergyScreen({
  context = { kind: 'settings' },
  back = '/settings',
}: {
  context?: ResourcesContext;
  back?: Back;
}) {
  if (context.kind === 'admin') return <AdminResources back={back} />;
  if (context.kind === 'settings') return <SettingsResources back={back} />;
  return <MemberResources context={context} back={back} />;
}

function ResourcesPage({ back, scope, children }: { back: Back; scope: string; children: ReactNode }) {
  return (
    <SettingsPage
      title="Resources"
      subtitle={scope}
      className="resources-screen"
      back={back}
      replaceBack
      controllerNavigation
    >
      {children}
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

function SettingsResources({ back }: { back: Back }) {
  const resources = useResources<ResourceContexts>('/energy/resources');
  return (
    <ResourcesPage back={back} scope="Settings">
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
    </ResourcesPage>
  );
}

function MemberResources({ context, back }: { context: GameContext; back: Back }) {
  const path =
    context.kind === 'editor' ? `/energy/resources/games/${encodeURIComponent(context.gameId)}` : '/energy/resources';
  const resources = useResources<ResourceContexts>(path);
  const data = resources.data;
  const game = context.kind === 'editor' ? data?.games[0] : undefined;
  const scope = context.kind === 'games' ? 'All games' : (game?.title ?? 'Game editor');
  return (
    <ResourcesPage back={back} scope={scope}>
      {resources.isPending ? (
        <p>Loading…</p>
      ) : data ? (
        <div className="resource-layout">
          <ResourceOverview data={data} refreshFailed={resources.isRefetchError} />
          <section className="resource-main" aria-label={game?.title ?? 'Resource details'}>
            {context.kind === 'games' ? (
              <GameUsage games={data.games} period={data.attribution.minerals} context />
            ) : game ? (
              <GameWork key={game.id} game={game} period={data.attribution.minerals} editor />
            ) : (
              <p>No resource activity for this game</p>
            )}
          </section>
        </div>
      ) : (
        <ResourcesError error={resources.error} />
      )}
    </ResourcesPage>
  );
}

function AdminResources({ back }: { back: Back }) {
  const resources = useResources<ResourceAdminContexts>('/energy/resources/admin');
  const data = resources.data;
  return (
    <ResourcesPage back={back} scope="Admin · all players">
      {resources.isPending ? (
        <p>Loading…</p>
      ) : data ? (
        <div className="resource-layout">
          <ResourceOverview data={data} refreshFailed={resources.isRefetchError} gasSpend={data.gasSpend} />
          <section className="resource-main" aria-label="Resource details">
            <ResourceAdminDetails
              players={data.players}
              assets={data.assets}
              codingSources={data.codingSources}
              unassigned={
                data.attribution.unassigned.mineralsPercent || data.attribution.unassigned.gasPercent ? (
                  <GlassWorkCard title="Unassigned usage" metrics={<Share {...data.attribution.unassigned} />} />
                ) : null
              }
            />
          </section>
        </div>
      ) : (
        <ResourcesError error={resources.error} />
      )}
    </ResourcesPage>
  );
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function ResourceOverview({
  data: { meters, attribution },
  refreshFailed,
  gasSpend,
}: {
  data: Pick<ResourceContexts, 'meters' | 'attribution'>;
  refreshFailed: boolean;
  gasSpend?: ResourceAdminContexts['gasSpend'];
}) {
  const minerals = attribution.minerals.basis === 'estimate';
  const gas = attribution.gas.basis === 'estimate';
  return (
    <div className="resource-overview">
      <ResourceBalances meters={meters} refreshFailed={refreshFailed} gasSpend={gasSpend} />
      {(minerals || gas) && (
        <small className="resource-share-note">
          {minerals &&
            `Estimated shares of recorded Minerals use, ${day(attribution.minerals.startsAt)}–${day(attribution.minerals.resetsAt)}.`}
          {minerals && gas && ' '}
          {gas && 'Estimated percentages of the Gas allowance.'}
        </small>
      )}
    </div>
  );
}
