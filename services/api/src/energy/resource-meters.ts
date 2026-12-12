import type { ResourceCodingSource, ResourceMeter } from '@ogm/contracts';

import { weekWindow } from '../budget/week.js';
import type { ProviderReading } from './providers.js';
import { readingResourceId } from './resources.js';

const HOUR = 3_600_000;
const CODING_PROVIDERS = new Set(['claude', 'codex']);

function period(reading: ProviderReading): { name: string; ms: number | null } | null {
  if (reading.durationMinutes !== undefined) {
    const minutes = reading.durationMinutes;
    const ms = minutes * 60_000;
    if (ms === 7 * 24 * HOUR) return { name: 'Weekly', ms };
    if (ms === 24 * HOUR) return { name: 'Daily', ms };
    if (minutes % 60 === 0) return { name: `${minutes / 60}-hour`, ms };
    return { name: `${minutes}-minute`, ms };
  }
  // Account aliases in the capacity response do not describe the allocation period.
  const value = reading.account ? '' : `${reading.id} ${reading.label}`.toLowerCase();
  if (/five[_ -]hours?|5[_ -]?h\b/u.test(value)) return { name: '5-hour', ms: 5 * HOUR };
  if (/seven[_ -]days?|week(?:ly)?|7[_ -]?d\b/u.test(value)) return { name: 'Weekly', ms: 7 * 24 * HOUR };
  if (/daily|one[_ -]day|24[_ -]?h\b/u.test(value)) return { name: 'Daily', ms: 24 * HOUR };
  if (/month(?:ly)?/u.test(value)) return { name: 'Monthly', ms: null };
  return reading.resetsAt ? { name: 'Provider window', ms: null } : null;
}

const unknown: ResourceMeter = { usedPercent: null, resetsAt: null, period: null, basis: 'unknown' };

function codingWindows(readings: ProviderReading[], now: Date) {
  const candidates = readings
    .filter((reading) => CODING_PROVIDERS.has(reading.provider) && reading.kind === 'subscription_window')
    .map((reading) => ({
      reading,
      used: reading.reportedUsedPercent === undefined ? reading.usedPercent : reading.reportedUsedPercent,
      period: period(reading),
    }));
  const fresh = candidates.filter(({ reading, used }) => {
    return (
      used !== null &&
      !reading.stale &&
      reading.basis !== 'unknown' &&
      (reading.resetsAt === null || Date.parse(reading.resetsAt) > now.getTime())
    );
  });
  return fresh.sort(
    (a, b) =>
      (b.used ?? 0) - (a.used ?? 0) ||
      Number(b.reading.resetsAt !== null) - Number(a.reading.resetsAt !== null) ||
      Number(Boolean(b.period?.ms)) - Number(Boolean(a.period?.ms)),
  );
}

export function resourceCodingSources(readings: ProviderReading[], now: Date): ResourceCodingSource[] {
  const sources = new Map<string, ResourceCodingSource & { provider: string; account: string }>();
  const counts = new Map<string, number>();
  // Prefer named windows while preserving the tightest reading within each source.
  const windows = codingWindows(readings, now).sort(
    (a, b) => Number(b.reading.durationMinutes !== undefined) - Number(a.reading.durationMinutes !== undefined),
  );
  for (const window of windows) {
    const { account, provider, resetsAt, basis } = window.reading;
    if (!account) continue;
    const id = readingResourceId({ ...window.reading, id: `${provider}:${account}` });
    if (sources.has(id)) continue;
    const label = provider === 'codex' ? 'Codex' : 'Claude';
    const source = { id, label, usedPercent: window.used, resetsAt, period: window.period?.name ?? null, basis };
    sources.set(id, { ...source, provider, account });
    counts.set(provider, (counts.get(provider) ?? 0) + 1);
  }
  return [...sources.values()].map(({ provider, account, ...source }) => ({
    ...source,
    label: (counts.get(provider) ?? 0) > 1 ? `${source.label} · ${account}` : source.label,
  }));
}

export function resourceMeters(readings: ProviderReading[], now: Date, zone: string) {
  const mineral = codingWindows(readings, now)[0];
  const knownPeriod = mineral?.period ?? null;
  const resetsAt = mineral?.reading.resetsAt ?? null;
  const start = resetsAt && knownPeriod?.ms ? Date.parse(resetsAt) - knownPeriod.ms : null;
  const accountingWindow =
    start !== null && start <= now.getTime() && resetsAt
      ? { startsAt: new Date(start).toISOString(), resetsAt }
      : weekWindow(now, zone);
  const gas = readings.find(({ id }) => id === 'fal');
  return {
    minerals: mineral
      ? { usedPercent: mineral.used, resetsAt, period: knownPeriod?.name ?? null, basis: mineral.reading.basis }
      : unknown,
    gas:
      gas && !gas.stale
        ? { usedPercent: gas.usedPercent, resetsAt: gas.resetsAt, period: 'No scheduled reset', basis: gas.basis }
        : unknown,
    accountingWindow,
    falCalls: gas && !gas.stale && gas.basis !== 'unknown' ? gas.falCalls : undefined,
  };
}
