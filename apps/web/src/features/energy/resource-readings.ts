import type { EnergySource } from '@ogm/contracts/browser';

export type Resource = 'minerals' | 'gas';

export function resourceReadings(sources: EnergySource[], resource: Resource): EnergySource[] {
  return sources.filter(({ id }) => (resource === 'gas' ? id === 'fal' : /^(claude|codex):/.test(id)));
}

export function tightestReading(sources: EnergySource[]): EnergySource | null {
  return sources.reduce<EnergySource | null>((best, source) => {
    if (source.usedPercent === null || source.stale || source.basis === 'unknown') return best;
    return best === null || best.usedPercent === null || source.usedPercent > best.usedPercent ? source : best;
  }, null);
}

export function remainingPercent(sources: EnergySource[]): number | null {
  const used = tightestReading(sources)?.usedPercent;
  return used === undefined || used === null ? null : Math.round(100 - used);
}

export function isEstimatedRemaining(sources: EnergySource[], remaining: number | null): boolean {
  return (
    remaining !== null &&
    sources.some(
      ({ usedPercent, basis, stale }) =>
        usedPercent !== null && !stale && basis === 'estimate' && Math.round(100 - usedPercent) === remaining,
    )
  );
}
