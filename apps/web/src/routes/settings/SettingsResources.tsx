import { Link } from 'react-router';
import { GlassResourceMeter } from '../../components/glass';
import { interimJobLeftPercent, useEnergy } from '../../features/energy/api';
import { isEstimatedRemaining, remainingPercent, resourceReadings } from '../../features/energy/resource-readings';

export function SettingsResources() {
  const { data } = useEnergy();
  const jobAllowance = interimJobLeftPercent(data);
  return (
    <Link className="settings-resource-link" to="/settings/energy">
      {(['minerals', 'gas'] as const).map((resource) => {
        const readings = resourceReadings(data?.sources ?? [], resource);
        const remaining = jobAllowance ?? remainingPercent(readings);
        const estimated = isEstimatedRemaining(readings, remaining);
        return (
          <GlassResourceMeter
            key={resource}
            resource={resource}
            value={remaining}
            detail={jobAllowance !== null ? 'Shared interim job limit' : estimated ? 'Estimate' : ''}
            progressLabel={jobAllowance !== null ? `Shared interim job allowance (${resource})` : undefined}
            icon={<img src={`/resources/${resource}.svg`} width="20" height="20" alt="" />}
          />
        );
      })}
    </Link>
  );
}
