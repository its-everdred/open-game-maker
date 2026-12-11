import type { BudgetSettings } from '@ogm/contracts';

type UnitSettings = Pick<BudgetSettings, 'unitLabel' | 'microUsdPerUnit'>;

// Display values use one decimal; API consumers may need the unrounded units for comparisons and weights.
export function toUnits(
  microUsd: number,
  settings: UnitSettings,
  precision: 'display' | 'unrounded' = 'display',
): { units: number; label: string } {
  const units = microUsd / settings.microUsdPerUnit;
  return { units: precision === 'display' ? Math.round(units * 10) / 10 : units, label: settings.unitLabel };
}
