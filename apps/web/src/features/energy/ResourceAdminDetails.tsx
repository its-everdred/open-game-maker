import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { ResourceAdminContexts } from '@ogm/contracts/browser';
import { GlassRow, GlassSegmented, GlassWorkCard } from '../../components/glass';
import { AdminError } from '../../routes/admin/AdminError';
import { ageText, amount, basisText } from './EnergyAdmin';
import { useEnergyAdmin } from './api';
import { resetDate } from './ResourceBalances';
import { GameUsage, ResourceAmount, ResourceDisclosure, Share } from './ResourceWork';

const tabs = [
  { value: 'players', label: 'Players' },
  { value: 'assets', label: 'Assets' },
  { value: 'sources', label: 'Sources' },
];

function Sources() {
  const admin = useEnergyAdmin();
  if (admin.isPending) return <p>Loading…</p>;
  if (admin.isError) return <AdminError errors={[admin.error]} />;
  return (
    <>
      <ul className="resource-list" aria-label="Sources">
        {admin.data.resources.map((resource) => (
          <li key={resource.id}>
            <GlassRow>
              <span className="settings-grow">
                {resource.label}
                <small>
                  {[
                    resource.resetsAt && `Resets ${resetDate(resource.resetsAt)}`,
                    basisText(resource),
                    resource.freshness === 'stale' && `Stale ${ageText(resource.ageMs)}`.trim(),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              {amount(resource.used, resource.unit)}
            </GlassRow>
          </li>
        ))}
      </ul>
      <Link to="/admin/energy/sources" className="ogm-glass-row settings-row">
        Limits and usage history
      </Link>
    </>
  );
}

export function ResourceAdminDetails({
  players,
  assets,
  unassigned,
}: Pick<ResourceAdminContexts, 'players' | 'assets'> & { unassigned: ReactNode }) {
  const [tab, setTab] = useState('players');
  return (
    <div className="resource-list">
      <GlassSegmented label="Resource breakdown" options={tabs} value={tab} onValueChange={setTab} />
      {tab === 'players' && (
        <>
          {players.length ? (
            <ul className="resource-list" aria-label="Players">
              {players.map((player) => (
                <li key={player.id}>
                  <ResourceDisclosure title={player.name} metrics={<Share {...player} />}>
                    <GameUsage games={player.games} />
                  </ResourceDisclosure>
                </li>
              ))}
            </ul>
          ) : (
            <p>No player usage recorded</p>
          )}
          {unassigned}
        </>
      )}
      {tab === 'assets' &&
        (assets.length ? (
          <ul className="resource-list" aria-label="Assets">
            {assets.map((asset) => (
              <li key={asset.kind}>
                <ResourceDisclosure
                  title={asset.label}
                  detail={`${asset.count} ${asset.count === 1 ? 'use' : 'uses'}`}
                  metrics={<ResourceAmount resource="gas" value={asset.gasPercent} />}
                >
                  <ul className="resource-list" aria-label={asset.label}>
                    {asset.items.map((item) => (
                      <li key={item.id}>
                        <GlassWorkCard
                          title={item.label}
                          metrics={<ResourceAmount resource="gas" value={item.gasPercent} />}
                        />
                      </li>
                    ))}
                  </ul>
                </ResourceDisclosure>
              </li>
            ))}
          </ul>
        ) : (
          <p>No generated asset usage recorded</p>
        ))}
      {tab === 'sources' && <Sources />}
    </div>
  );
}
