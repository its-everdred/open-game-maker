import { useState } from 'react';

import type { EnergyPreference } from '@ogm/contracts/browser';

import { useAdminMe } from '../../routes/admin/api';
import { useEnergy, useEnergyAdmin, useSetPreference } from './api';
import { EnergyWindows, LEVEL_LABELS } from './EnergyWindows';
import './energy.css';

const PREFERENCES: { value: EnergyPreference; label: string }[] = [
  { value: 'save', label: 'Save resources' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'best', label: 'Best Quality' },
];

export function EnergyScreen() {
  const energy = useEnergy();
  const setPreference = useSetPreference();
  const me = useAdminMe();
  const [dollars, setDollars] = useState(false);
  const isAdmin = me.data?.platformRole === 'admin' || me.data?.platformRole === 'maintainer';
  const admin = useEnergyAdmin(isAdmin && dollars);

  if (energy.isPending) return <p>Loading…</p>;
  if (energy.isError) return <p role="alert">Unavailable</p>;
  const view = energy.data;

  return (
    <section className="energy-screen">
      <h2>Minerals and Gas: {LEVEL_LABELS[view.level]}</h2>
      {isAdmin ? (
        <label>
          <input type="checkbox" checked={dollars} onChange={(event) => setDollars(event.target.checked)} />
          Show dollar amounts
        </label>
      ) : null}
      <EnergyWindows view={view} services dollarResources={isAdmin && dollars ? admin.data?.resources : undefined} />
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
    </section>
  );
}
