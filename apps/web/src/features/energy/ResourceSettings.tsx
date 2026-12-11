import type { EnergyPreference, EnergyView } from '@ogm/contracts/browser';
import { Icon } from '../../components/Icon';
import { GlassProgress, GlassRow, GlassSegmented } from '../../components/glass';
import { FreshSignIn, needsFreshSignIn } from '../../routes/admin/AdminError';
import { useEnergy, useSetPreference } from './api';

const PREFERENCES: { value: EnergyPreference; label: string }[] = [
  { value: 'save', label: 'Save' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'best', label: 'Best' },
];

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function ResourcesError({ error }: { error: unknown }) {
  return needsFreshSignIn(error) ? <FreshSignIn /> : <p role="alert">Resources unavailable</p>;
}

export function ResourceSettings({ showStatus }: { showStatus: boolean }) {
  const energy = useEnergy();
  const setPreference = useSetPreference();
  if (energy.isPending) return showStatus ? <p>Loading…</p> : null;
  if (energy.isError) return showStatus ? <ResourcesError error={energy.error} /> : null;
  const view = energy.data;
  return (
    <>
      {view.weeklyJobs && (
        <div className="settings-group">
          <Jobs label="New games" icon="plus" jobs={view.weeklyJobs} kind="newGames" />
          <Jobs label="Edits" icon="edit" jobs={view.weeklyJobs} kind="edits" />
        </div>
      )}
      <div className="settings-group">
        {view.services.map(({ service, usedPercent }) => {
          const name = service === 'voice' ? 'Voice' : 'Images';
          const left = usedPercent === null ? null : Math.round(100 - usedPercent);
          return (
            <GlassRow className="settings-row" key={service}>
              <span className={`settings-icon resource-icon-${service}`}>
                <Icon name={service === 'voice' ? 'mic' : 'layers'} />
              </span>
              <span className="settings-grow">
                {name}
                {left !== null && <GlassProgress label={`${name} remaining`} value={left} />}
              </span>
              <span className="resource-amount">{left === null ? 'Unknown' : `${left}%`}</span>
            </GlassRow>
          );
        })}
      </div>
      <GlassRow className="settings-row resource-quality">
        Build quality
        <GlassSegmented
          label="Build quality"
          value={view.preference}
          disabled={setPreference.isPending}
          options={PREFERENCES}
          onValueChange={(value) => setPreference.mutate(value as EnergyPreference)}
        />
      </GlassRow>
    </>
  );
}

function Jobs({
  label,
  icon,
  jobs,
  kind,
}: {
  label: string;
  icon: string;
  jobs: NonNullable<EnergyView['weeklyJobs']>;
  kind: 'newGames' | 'edits';
}) {
  const { limit, remaining } = jobs[kind];
  return (
    <GlassRow className="settings-row">
      <span className={`settings-icon resource-icon-${kind}`}>
        <Icon name={icon} />
      </span>
      <span className="settings-grow">
        {label}
        {limit !== null && <small>resets {day(jobs.resetsAt)}</small>}
      </span>
      <span className="resource-amount">{limit === null ? 'Unlimited' : `${remaining} / ${limit}`}</span>
    </GlassRow>
  );
}
