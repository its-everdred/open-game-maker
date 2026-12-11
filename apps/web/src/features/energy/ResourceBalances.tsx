import type { ResourceAdminContexts, ResourceMeter } from '@ogm/contracts/browser';
import { GlassResourceMeter } from '../../components/glass';
import type { Resource } from './resource-readings';

const usd = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });
const formatUsd = (micro: number) => usd.format(micro / 1_000_000);

export function resetDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

export function ResourceBalances({
  meters,
  refreshFailed,
  gasSpend,
}: {
  meters: Record<Resource, ResourceMeter>;
  refreshFailed: boolean;
  gasSpend?: ResourceAdminContexts['gasSpend'];
}) {
  const gasDetail = gasSpend
    ? `${formatUsd(Math.max(0, gasSpend.limitMicroUsd - gasSpend.usedMicroUsd))} of ${formatUsd(gasSpend.limitMicroUsd)} left`
    : undefined;
  return (
    <div className="resource-tiles">
      {refreshFailed && (
        <small role="status" className="resource-share-note">
          Showing the last reading
        </small>
      )}
      {(['minerals', 'gas'] as const).map((resource) => {
        const { usedPercent, resetsAt, period, basis } = meters[resource];
        const name = resource === 'minerals' ? 'Minerals' : 'Gas';
        return (
          <GlassResourceMeter
            key={resource}
            role="region"
            aria-label={name}
            resource={resource}
            presentation="used"
            value={usedPercent === null ? null : Math.round(usedPercent)}
            icon={<img src={`/resources/${resource}.svg`} width="28" height="28" alt="" />}
            detail={resetsAt ? `Resets ${resetDate(resetsAt)}` : ''}
            period={[period, basis === 'estimate' ? 'estimate' : null].filter(Boolean).join(' · ')}
            extraDetail={resource === 'gas' ? gasDetail : undefined}
          />
        );
      })}
    </div>
  );
}
