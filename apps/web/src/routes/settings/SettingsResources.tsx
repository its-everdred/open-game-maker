import { Link } from 'react-router';
import { GlassResourceMeter } from '../../components/glass';
import { useEnergy } from '../../features/energy/api';
import { isEstimatedRemaining, remainingPercent, resourceReadings } from '../../features/energy/resource-readings';

export function SettingsResources() {
  const { data } = useEnergy();
  return (
    <Link className="settings-resource-link" to="/settings/energy">
      {(['minerals', 'gas'] as const).map((resource) => {
        const readings = resourceReadings(data?.sources ?? [], resource);
        const remaining = remainingPercent(readings);
        const estimated = isEstimatedRemaining(readings, remaining);
        return (
          <GlassResourceMeter
            key={resource}
            resource={resource}
            value={remaining}
            detail={estimated ? 'Estimate' : ''}
            icon={<img src={`/resources/${resource}.svg`} width="20" height="20" alt="" />}
          />
        );
      })}
    </Link>
  );
}
