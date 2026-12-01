import { schema, type Db } from '@ogm/db';
import { eq } from 'drizzle-orm';

import { dayKey } from './reset.js';

// Charge the full cap for every day a draft may have run, including the day it stops. This is
// conservative when actual usage is unavailable and keeps reservations after the draft is deleted.
export function draftCharges(db: Db, familyId: string, now: Date, zone: string, userId?: string): number {
  const where = userId ? eq(schema.draftBudget.userId, userId) : eq(schema.draftBudget.familyId, familyId);
  const today = dayKey(now, zone);
  return db
    .select()
    .from(schema.draftBudget)
    .where(where)
    .all()
    .reduce((total, row) => {
      const started = dayKey(new Date(row.startedAt), zone);
      const ended = row.settledAt === null ? null : dayKey(new Date(row.settledAt), zone);
      return started <= today && (ended === null || ended >= today) ? total + row.capMicroUsd : total;
    }, 0);
}
