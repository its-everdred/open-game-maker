import type { EnergySource } from '@ogm/contracts/browser';
import { GlassPane, GlassProgress } from '../../components/glass';
import { sourceNote } from './EnergyWindows';
import { isEstimatedRemaining, remainingPercent, type Resource } from './resource-readings';

export function ResourceSummary({
  resource,
  sources,
  jobAllowance = null,
}: {
  resource: Resource;
  sources: EnergySource[];
  jobAllowance?: number | null;
}) {
  const name = resource === 'minerals' ? 'Minerals' : 'Gas';
  const left = jobAllowance ?? remainingPercent(sources);
  const estimated = jobAllowance === null && isEstimatedRemaining(sources, left);
  return (
    <GlassPane className={`resource-summary resource-summary-${resource}`}>
      <div className="resource-summary-heading">
        <img src={`/resources/${resource}.svg`} width="56" height="56" alt="" />
        <h3>
          {name}
          {estimated && <small> · Estimate</small>}
        </h3>
        <strong>{left === null ? 'Unknown' : `${left}%`}</strong>
      </div>
      {jobAllowance !== null && <span>Shared interim job limit</span>}
      {left !== null && (
        <GlassProgress
          label={jobAllowance !== null ? `Shared interim job allowance (${resource})` : `${name} remaining`}
          value={left}
          tone={resource}
        />
      )}
      {sources.map((source) => (
        <div className="resource-summary-source" key={source.id}>
          <span>
            {source.label} · {sourceNote(source)}
          </span>
        </div>
      ))}
    </GlassPane>
  );
}
