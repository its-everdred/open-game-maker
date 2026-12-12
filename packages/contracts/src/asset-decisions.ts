import { z } from 'zod';

/** Explicit game-owned decisions; an absent entry means that no decision has been recorded. */
export const AssetDecision = z
  .object({
    id: z.string().min(1).max(500),
    state: z.enum(['allowed', 'not-yet', 'disliked']),
    at: z.iso.datetime({ offset: true }),
    decidedBy: z.string().min(1).max(200),
    note: z.string().trim().min(1).max(500).optional(),
    sourceCard: z.string().min(1).max(500).optional(),
  })
  .strict();

export const AssetDecisions = z
  .object({
    version: z.literal(1),
    assets: z.array(AssetDecision),
  })
  .strict()
  .refine((value) => new Set(value.assets.map(({ id }) => id)).size === value.assets.length, {
    message: 'duplicate asset decision id',
  });

export type AssetDecision = z.infer<typeof AssetDecision>;
export type AssetDecisions = z.infer<typeof AssetDecisions>;

export function updateAssetDecisions(current: AssetDecisions, updates: readonly AssetDecision[]): AssetDecisions {
  const entries = new Map(AssetDecisions.parse(current).assets.map((entry) => [entry.id, entry]));
  for (const entry of updates) entries.set(entry.id, AssetDecision.parse(entry));
  return AssetDecisions.parse({ version: 1, assets: [...entries.values()].sort((a, b) => a.id.localeCompare(b.id)) });
}

export function serializeAssetDecisions(value: AssetDecisions): string {
  return `${JSON.stringify(AssetDecisions.parse(value), null, 2)}\n`;
}
