import type { ResourceMeter } from '@ogm/contracts/browser';
import { GlassResourceMeter } from '../../components/glass';
import type { Resource } from './resource-readings';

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
}: {
  meters: Record<Resource, ResourceMeter>;
  refreshFailed: boolean;
}) {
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
            icon={<img src={`/resources/${resource}.svg`} width="56" height="56" alt="" />}
            detail={[
              period,
              resetsAt ? `Resets ${resetDate(resetsAt)}` : null,
              basis === 'estimate' ? 'estimate' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        );
      })}
    </div>
  );
}
