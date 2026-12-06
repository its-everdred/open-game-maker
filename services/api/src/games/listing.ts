import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { schema, type Db } from '@ogm/db';
import { eq } from 'drizzle-orm';
import { HttpError } from '../app/errors.js';

/**
 * A private family game may lock assets whose pack forbids redistribution (its builds are served only behind login).
 * It cannot be listed while it holds any: the refusal names each one so the creator can swap them out first.
 */
export function assertListable(checkout: string | undefined, gamePath: string | null): void {
  if (checkout === undefined || gamePath === null) return;
  let raw: string;
  try {
    raw = readFileSync(join(checkout, gamePath, 'assets.lock.json'), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  let assets: unknown;
  try {
    assets = (JSON.parse(raw) as { assets?: unknown }).assets;
  } catch {
    throw new HttpError(409, 'assets_lock_unreadable', 'assets.lock.json is not valid JSON');
  }
  const restricted = (
    Array.isArray(assets) ? (assets as Array<{ id?: unknown; rights?: { redistribution?: unknown } }>) : []
  )
    .filter((entry) => entry.rights?.redistribution === 'none')
    .map((entry) => String(entry.id));
  if (restricted.length > 0)
    throw new HttpError(
      409,
      'private_assets_locked',
      `the game holds assets whose pack forbids redistribution: ${restricted.join(', ')}`,
      { assets: restricted },
    );
}

/** {@link assertListable} for a registered game, read from its build daemon's checkout. */
export function assertGameListable(db: Db, game: { slug: string | null; githubPath: string | null }): void {
  if (!game.slug) return;
  const daemon = db
    .select({ checkoutPath: schema.gameDaemons.checkoutPath })
    .from(schema.gameDaemons)
    .where(eq(schema.gameDaemons.slug, game.slug))
    .get();
  assertListable(daemon?.checkoutPath, game.githubPath);
}
