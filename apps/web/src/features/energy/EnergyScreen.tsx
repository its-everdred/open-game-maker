import type { EnergyPreference } from '@ogm/contracts/browser';
import { useNavigate } from 'react-router';
import { Icon } from '../../components/Icon';
import { GlassOrb } from '../../components/glass';
import kit from '../../routes/glass-kit.module.css';

import { FreshSignIn, needsFreshSignIn } from '../../routes/admin/AdminError';
import { displayEnergyLevel, interimJobLeftPercent, useEnergy, useSetPreference } from './api';
import { EnergyWindows, LEVEL_LABELS } from './EnergyWindows';
import { ResourceSummary } from './ResourceSummary';
import { resourceReadings } from './resource-readings';
import './energy.css';

const PREFERENCES: { value: EnergyPreference; label: string }[] = [
  { value: 'save', label: 'Save resources' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'best', label: 'Best Quality' },
];

export function EnergyScreen() {
  const navigate = useNavigate();
  const energy = useEnergy();
  const setPreference = useSetPreference();

  const view = energy.data;

  return (
    <div className={`${kit.g} settings-screen settings-glass resources-screen`}>
      <div className={kit.glows} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <header className="settings-glass-header">
        <GlassOrb size="sm" aria-label="Back" onClick={() => navigate('/settings')}>
          <Icon name="caretLeft" />
        </GlassOrb>
        <h1>Resources</h1>
      </header>
      <section className="energy-screen settings-glass-content">
        {energy.isPending ? (
          <p>Loading…</p>
        ) : energy.isError ? (
          needsFreshSignIn(energy.error) ? (
            <FreshSignIn />
          ) : (
            <p role="alert">Unavailable</p>
          )
        ) : view ? (
          <>
            <h2 className="resource-status">Minerals and Gas: {LEVEL_LABELS[displayEnergyLevel(view)]}</h2>
            <div className="resource-summaries">
              <ResourceSummary
                resource="minerals"
                sources={resourceReadings(view.sources ?? [], 'minerals')}
                jobAllowance={interimJobLeftPercent(view)}
              />
              <ResourceSummary
                resource="gas"
                sources={resourceReadings(view.sources ?? [], 'gas')}
                jobAllowance={interimJobLeftPercent(view)}
              />
            </div>
            <EnergyWindows view={view} services />
            <fieldset aria-label="Resource preference" disabled={setPreference.isPending}>
              {PREFERENCES.map(({ value, label }) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="energy-preference"
                    value={value}
                    checked={view.preference === value}
                    onChange={() => setPreference.mutate(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          </>
        ) : null}
      </section>
    </div>
  );
}
