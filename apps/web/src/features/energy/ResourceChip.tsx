import { useEnergy } from './api';

/** Remaining provider limits; a missing or stale reading is shown as unknown. */
export function ResourceChip({ onToggle }: { onToggle(): void }) {
  const { data } = useEnergy();
  const remaining = (pattern: RegExp) => {
    const values = (data?.sources ?? [])
      .filter((source) => pattern.test(source.id) && !source.stale && source.usedPercent !== null)
      .map((source) => source.usedPercent!);
    return values.length ? Math.round(100 - Math.max(...values)) : null;
  };
  const minerals = remaining(/^(claude|codex):/);
  const gas = remaining(/^fal$/);
  return (
    <button
      type="button"
      className="studio-resource-chip"
      onClick={onToggle}
      aria-label={`Minerals ${minerals === null ? 'unknown' : `${minerals} percent remaining`}, Gas ${gas === null ? 'unknown' : `${gas} percent remaining`}`}
    >
      <img src="/resources/minerals.svg" alt="" />
      {minerals ?? '–'}
      <span aria-hidden="true" />
      <img src="/resources/gas.svg" alt="" />
      {gas ?? '–'}
    </button>
  );
}
