import { z } from 'zod';

/** The game-owned selection of catalogue assets, independent of the assets actually shipped. */
export const AssetAllowlistEntry = z
  .object({
    id: z.string().min(1),
    addedBy: z.string().min(1),
    note: z.string().min(1).optional(),
  })
  .strict();

export const AssetAllowlist = z
  .object({
    version: z.literal(1),
    assets: z.array(AssetAllowlistEntry),
  })
  .strict()
  .refine((list) => new Set(list.assets.map((entry) => entry.id)).size === list.assets.length, {
    message: 'duplicate asset id',
  });

export type AssetAllowlist = z.infer<typeof AssetAllowlist>;
export type AssetAllowlistEntry = z.infer<typeof AssetAllowlistEntry>;

/** Stable serialization shared by the app and CLI. Existing entries retain their attribution. */
export function updateAssetAllowlist(
  current: AssetAllowlist,
  additions: readonly AssetAllowlistEntry[],
  removals: readonly string[] = [],
): AssetAllowlist {
  const entries = new Map(AssetAllowlist.parse(current).assets.map((entry) => [entry.id, entry]));
  for (const id of removals) entries.delete(id);
  for (const entry of additions) {
    const checked = AssetAllowlistEntry.parse(entry);
    if (!entries.has(checked.id)) entries.set(checked.id, checked);
  }
  return AssetAllowlist.parse({
    version: 1,
    assets: [...entries.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  });
}

export function serializeAssetAllowlist(list: AssetAllowlist): string {
  return `${JSON.stringify(AssetAllowlist.parse(list), null, 2)}\n`;
}
