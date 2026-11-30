import type { EnergyAdminView, EnergyLevel, EnergyPreference, EnergyView, EnergyWindowName } from '@ogm/contracts';

import { bindingConstraint, subscriptionEstimates } from './resources.js';
import type { EnergySnapshot } from './source.js';

const WINDOWS: readonly EnergyWindowName[] = ['day', 'week', 'month'];
const SERVICES = ['voice', 'images'] as const;
// Below this share left in the tightest known limit, Energy is Limited.
const LIMITED_BELOW = 0.25;

function usedPercent(used: number | null, limit: number | null): number | null {
  if (used === null || limit === null) return null;
  if (limit === 0) return 100;
  return Math.min(100, Math.round((used / limit) * 100));
}

// The tightest known limit decides the status, provider readings included (an unknown or stale reading has no
// share and decides nothing); with no known limit it is unknown, not healthy.
export function energyLevel(snapshot: EnergySnapshot): EnergyLevel {
  if (snapshot.capacity) {
    const capacityLevel = snapshot.capacity.energy.level;
    const capacityLeft = capacityLevel === null ? null : Math.min(1, Math.max(0, capacityLevel));
    const instanceLeft = snapshot.resources
      .filter(({ id }) => /^instance\/(day|week|month)$/.test(id))
      .map((resource) => (resource.left === null || resource.limit === null ? null : resource.left / resource.limit))
      .filter((left): left is number => left !== null);
    const left = [...(capacityLeft === null ? [] : [capacityLeft]), ...instanceLeft];
    if (snapshot.capacity.energy.state === 'exhausted' || left.some((value) => value <= 0)) return 'critical';
    if (left.length === 0) return 'unknown';
    const tightest = Math.min(...left);
    if (tightest <= 0) return 'critical';
    return tightest < LIMITED_BELOW ? 'limited' : 'healthy';
  }
  const left = snapshot.readings
    .filter(({ id }) => /^(claude|codex):/.test(id) || id === 'fal')
    .flatMap(({ usedPercent }) => (usedPercent === null ? [] : [1 - usedPercent / 100]));
  if (left.length === 0) return 'unknown';
  const tightest = Math.min(...left);
  if (tightest <= 0) return 'critical';
  return tightest < LIMITED_BELOW ? 'limited' : 'healthy';
}

export function playerView(snapshot: EnergySnapshot, preference: EnergyPreference): EnergyView {
  return {
    level: energyLevel(snapshot),
    preference,
    windows: WINDOWS.map((window) => ({
      window,
      usedPercent: usedPercent(snapshot.usage[window], snapshot.limits[window]),
      resetsAt: snapshot.resetsAt[window],
    })),
    // An admin's dollar limit wins; otherwise the provider's own reading for that service (ElevenLabs for voice).
    services: SERVICES.map((service) => ({
      service,
      usedPercent:
        usedPercent(snapshot.usage[service], snapshot.limits[service]) ??
        snapshot.readings.find((reading) => reading.service === service)?.usedPercent ??
        null,
    })),
    sources: snapshot.readings
      .filter(({ kind }) => kind !== 'cap')
      .map(({ id, label, usedPercent, resetsAt, basis, observedAt, stale }) => ({
        id,
        label,
        usedPercent,
        resetsAt,
        basis,
        observedAt,
        stale,
      })),
  };
}

export function adminView(
  snapshot: EnergySnapshot,
  preference: EnergyPreference,
  history: EnergyAdminView['history'] = [],
): EnergyAdminView {
  return {
    ...playerView(snapshot, preference),
    limits: snapshot.limits,
    usage: snapshot.usage,
    pool: { binding: bindingConstraint(snapshot.resources) },
    resources: snapshot.resources,
    caps: snapshot.caps,
    history,
    subscriptions: subscriptionEstimates(snapshot.resources, snapshot.capValues),
  };
}

// The first window a build of `amountMicroUsd` would overrun, and when it resets; null when it fits them all.
export function energyBlock(
  snapshot: EnergySnapshot,
  amountMicroUsd: number,
): { window: EnergyWindowName; resetsAt: string } | null {
  for (const window of WINDOWS) {
    const limit = snapshot.limits[window];
    if (limit !== null && snapshot.usage[window] + amountMicroUsd > limit) {
      return { window, resetsAt: snapshot.resetsAt[window] };
    }
  }
  return null;
}
