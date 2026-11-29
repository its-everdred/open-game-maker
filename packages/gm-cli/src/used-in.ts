import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { UsedInGame } from '@ogm/asset-cards';

import { gameIdOf, scanGames, type Game } from './assets-export/plan.js';
import { readLock } from './lock.js';
import { scanReferences, usedAt } from './references.js';

function headOf(dir: string): string | null {
  const result = spawnSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : null;
}

/**
 * The games a used-in scan reads: the game in `dir` when it holds an asset list, else every game under `dir/games`
 * (an Open-Games checkout).
 */
export async function usedInGames(dir: string): Promise<Game[]> {
  const lock = await readLock(dir);
  if (lock !== null) return [{ id: await gameIdOf(dir), dir, lock }];
  return existsSync(join(dir, 'games')) ? scanGames(join(dir, 'games')) : [];
}

/** Each listed asset's places in its game's code, the same scan `gm assets unused` reads; unused entries are left out. */
export async function scanUsedIn(games: Game[], sha?: string | null): Promise<Record<string, UsedInGame>> {
  const result: Record<string, UsedInGame> = {};
  for (const game of games) {
    const references = await scanReferences(game.dir);
    const assets: UsedInGame['assets'] = {};
    for (const entry of game.lock.assets) {
      const sites = usedAt(entry, references);
      if (sites.length > 0) assets[entry.id] = sites;
    }
    result[game.id] = { sha: sha === undefined ? headOf(game.dir) : sha, builtAt: new Date().toISOString(), assets };
  }
  return result;
}
