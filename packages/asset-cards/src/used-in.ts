import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { z } from 'zod';

/** Where the library keeps the index of which game uses each asset, beside the card index. */
export const USED_IN_PATH = join('index', 'used-in.json');

/** One place a game's shipped code names an asset: the game's slug and a file relative to the game folder. */
export type UsedInEntry = { game: string; file: string; line: number };

const siteSchema = z.object({ file: z.string(), line: z.number().int().positive() });
const gameSchema = z.object({
  /** The commit the game was scanned at, when the scan came from a git checkout. */
  sha: z.string().nullable(),
  builtAt: z.string(),
  assets: z.record(z.string(), z.array(siteSchema)),
});
const indexSchema = z.object({ version: z.literal(1), games: z.record(z.string(), gameSchema) });

export type UsedInGame = z.infer<typeof gameSchema>;
export type UsedInIndex = z.infer<typeof indexSchema>;

/** The saved index, or an empty one when none has been built; a malformed file is an error, not an empty index. */
export async function readUsedIn(root: string): Promise<UsedInIndex> {
  let raw: string;
  try {
    raw = await readFile(join(root, USED_IN_PATH), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { version: 1, games: {} };
    throw error;
  }
  return indexSchema.parse(JSON.parse(raw));
}

/**
 * Replace the scanned games' entries and keep every other game's, so a publish from one repository does not erase
 * the games another repository holds.
 */
export async function writeUsedIn(root: string, games: Record<string, UsedInGame>): Promise<UsedInIndex> {
  const current = await readUsedIn(root);
  const next: UsedInIndex = { version: 1, games: { ...current.games, ...games } };
  const directory = join(root, 'index');
  const temporary = join(directory, `.used-in.${process.pid}.${randomUUID()}.tmp`);
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`);
    await rename(temporary, join(root, USED_IN_PATH));
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
  return next;
}

/** Asset id → every place it is used, ordered by game, file and line. */
export function usedInByAsset(index: UsedInIndex): Map<string, UsedInEntry[]> {
  const byAsset = new Map<string, UsedInEntry[]>();
  for (const game of Object.keys(index.games).sort()) {
    for (const [id, sites] of Object.entries(index.games[game]!.assets)) {
      const list = byAsset.get(id) ?? [];
      list.push(...sites.map((site) => ({ game, file: site.file, line: site.line })));
      byAsset.set(id, list);
    }
  }
  for (const list of byAsset.values())
    list.sort((a, b) => a.game.localeCompare(b.game) || a.file.localeCompare(b.file) || a.line - b.line);
  return byAsset;
}
