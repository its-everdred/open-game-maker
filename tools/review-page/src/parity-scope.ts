/** Apply the parity gate only to a design ticket or a screen with a recorded reference. */
export function requiresParity(labels: readonly string[], screen?: { source?: unknown; target?: unknown }): boolean {
  const hasReference = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
  return labels.includes('role:design') || hasReference(screen?.source) || hasReference(screen?.target);
}

/** Preserve unrelated cards without invoking any parity work. */
export function gateParityScope<T>(
  card: T,
  labels: readonly string[],
  screen: { source?: unknown; target?: unknown } | undefined,
  gate: (card: T) => T | undefined,
): T | undefined {
  return requiresParity(labels, screen) ? gate(card) : card;
}
