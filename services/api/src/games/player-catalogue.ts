import { schema, type Db } from '@ogm/db';
import { eq } from 'drizzle-orm';

const KEY = 'player_catalogue:games';

export function playerCatalogue(db: Db): string[] {
  const value = db
    .select({ value: schema.appMeta.value })
    .from(schema.appMeta)
    .where(eq(schema.appMeta.key, KEY))
    .get()?.value;
  try {
    const parsed: unknown = JSON.parse(value ?? 'null');
    return Array.isArray(parsed) && parsed.every((id) => typeof id === 'string') ? parsed : [];
  } catch {
    return [];
  }
}

export function setPlayerCatalogue(db: Db, ids: string[]): void {
  db.insert(schema.appMeta)
    .values({ key: KEY, value: JSON.stringify(ids) })
    .onConflictDoUpdate({
      target: schema.appMeta.key,
      set: { value: JSON.stringify(ids) },
    })
    .run();
}
