import {
  energyLevelFromUsedPercent,
  type EnergyAdminView,
  type EnergyLevel,
  type EnergyPreference,
  type EnergyView,
  type EnergyWindowName,
} from '@ogm/contracts';

import { bindingConstraint, readingResourceId, subscriptionEstimates } from './resources.js';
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

type RingBinding = NonNullable<EnergyView['binding']>;
type RingCandidate = { left: number; binding: RingBinding | null };

function ringFromCandidates(candidates: RingCandidate[]): { level: EnergyLevel; binding: RingBinding | null } {
  if (candidates.length === 0) return { level: 'unknown', binding: null };
  const tightest = candidates.reduce((a, b) => (a.left <= b.left ? a : b));
  if (tightest.left <= 0) return { level: 'critical', binding: tightest.binding };
  return { level: tightest.left < LIMITED_BELOW ? 'limited' : 'healthy', binding: tightest.binding };
}

// aiur names the source, not necessarily an account. Only quote an account when it can be identified unambiguously.
function capacityBinding(snapshot: EnergySnapshot): RingBinding | null {
  const capacity = snapshot.capacity;
  if (!capacity?.energy.binding_source) return null;
  const source = capacity.sources.find(({ backend }) => backend === capacity.energy.binding_source);
  if (!source) return null;
  const target = capacity.energy.level === null ? null : capacity.energy.level * 100;
  const matching = source.accounts.filter((account) => {
    const remaining = account.projected_percent ?? account.remaining_percent;
    return (
      !account.reserved &&
      (account.freshness === 'fresh' || account.freshness === 'partial') &&
      remaining !== null &&
      (target === null
        ? capacity.energy.state === 'exhausted' && remaining === 0
        : Math.abs(remaining - target) < 0.001)
    );
  });
  if (matching.length === 1) {
    const resource = snapshot.resources.find(({ id }) => id === `${source.backend}/${matching[0]!.account}`);
    return resource?.freshness === 'fresh' ? { id: resource.id, resetsAt: resource.resetsAt } : null;
  }
  if (matching.length === 0 && source.accounts.length === 0 && source.balance) {
    const resource = snapshot.resources.find(({ id }) => id === `${source.backend}/balance`);
    return resource?.freshness === 'fresh' ? { id: resource.id, resetsAt: resource.resetsAt } : null;
  }
  return null;
}

// Keep the reason and level together so the agent never cites a resource that did not decide the ring.
function ring(snapshot: EnergySnapshot): { level: EnergyLevel; binding: RingBinding | null } {
  if (snapshot.capacity) {
    const capacityLevel = snapshot.capacity.energy.level;
    const capacityLeft = capacityLevel === null ? null : Math.min(1, Math.max(0, capacityLevel));
    const candidates: RingCandidate[] = snapshot.resources
      .filter(({ id }) => /^instance\/(day|week|month)$/.test(id))
      .flatMap((resource) =>
        resource.left === null || resource.limit === null
          ? []
          : [
              {
                left: resource.limit === 0 ? 0 : resource.left / resource.limit,
                binding: { id: resource.id, resetsAt: resource.resetsAt },
              },
            ],
      );
    if (snapshot.capacity.energy.state === 'exhausted') {
      return { level: 'critical', binding: capacityBinding(snapshot) };
    }
    if (capacityLeft !== null) candidates.push({ left: capacityLeft, binding: capacityBinding(snapshot) });
    return ringFromCandidates(candidates);
  }
  const candidates = snapshot.readings
    .filter(({ id, stale, basis }) => (/^(claude|codex):/.test(id) || id === 'fal') && !stale && basis !== 'unknown')
    .flatMap((reading) =>
      reading.usedPercent === null
        ? []
        : [
            {
              left: 1 - reading.usedPercent / 100,
              binding: { id: readingResourceId(reading), resetsAt: reading.resetsAt },
            },
          ],
    );
  return ringFromCandidates(candidates);
}

export function energyLevel(snapshot: EnergySnapshot): EnergyLevel {
  return ring(snapshot).level;
}

export function playerView(snapshot: EnergySnapshot, preference: EnergyPreference): EnergyView {
  return {
    ...ring(snapshot),
    preference,
    windows: WINDOWS.map((window) => ({
      window,
      usedPercent: usedPercent(snapshot.usage[window], snapshot.limits[window]),
      resetsAt: snapshot.resetsAt[window],
    })),
    // Both the service cap and provider allowance must fit; unknown or stale readings cannot supply a share.
    services: SERVICES.map((service) => {
      const known = [
        usedPercent(snapshot.usage[service], snapshot.limits[service]),
        ...snapshot.readings
          .filter(
            (reading) =>
              !reading.stale &&
              reading.basis !== 'unknown' &&
              (reading.service === service || (service === 'images' && reading.provider === 'fal')),
          )
          .map((reading) => reading.usedPercent),
      ].filter((value): value is number => value !== null);
      const share = known.length ? Math.max(...known) : null;
      return { service, usedPercent: share, level: energyLevelFromUsedPercent(share) };
    }),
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
