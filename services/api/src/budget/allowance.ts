import { schema, type Db } from '@ogm/db';
import { and, eq, gte, lte } from 'drizzle-orm';

import { dayKey, nextReset } from './reset.js';
import { dailyAllowance, getBudgetSettings, type BudgetDefaults } from './settings.js';
import { draftCharges } from './draft-charges.js';

type Charge = { reservation: number; release: number; usage: number; adjustment: number };

function charges(db: Db, familyId: string, key: string, userId?: string): number {
  const adjacent = (days: number) => {
    const date = new Date(`${key}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  const where = userId
    ? and(
        eq(schema.budgetLedger.userId, userId),
        gte(schema.budgetLedger.dayKey, adjacent(-2)),
        lte(schema.budgetLedger.dayKey, adjacent(2)),
      )
    : and(eq(schema.budgetLedger.familyId, familyId), eq(schema.budgetLedger.dayKey, key));
  const rows = db.select().from(schema.budgetLedger).where(where).all();
  // Two reset zones can differ by 26 hours. Count nearby days from other families conservatively,
  // so changing family cannot reset a running job's allowance.
  return netCharges(userId ? rows.filter((row) => row.familyId !== familyId || row.dayKey === key) : rows);
}

// A job's charge: its open reservation, plus usage beyond it, plus adjustments.
export function netCharges(rows: readonly { jobId: string; kind: keyof Charge; amountMicroUsd: number }[]): number {
  const byJob = new Map<string, Charge>();
  for (const row of rows) {
    const charge = byJob.get(row.jobId) ?? { reservation: 0, release: 0, usage: 0, adjustment: 0 };
    charge[row.kind] += row.amountMicroUsd;
    byJob.set(row.jobId, charge);
  }
  return [...byJob.values()].reduce(
    (total, charge) =>
      total +
      Math.max(0, charge.reservation - charge.release) +
      Math.max(0, charge.usage - charge.reservation) +
      charge.adjustment,
    0,
  );
}

export function allowanceRemaining(input: {
  db: Db;
  familyId: string;
  userId: string;
  now: Date;
  defaults: BudgetDefaults;
}) {
  const settings = getBudgetSettings(input.db, input.familyId, input.defaults);
  const dailyMicroUsd = dailyAllowance(input.db, input.familyId, input.userId, input.defaults);
  return {
    dailyMicroUsd,
    remainingMicroUsd: Math.max(
      0,
      dailyMicroUsd -
        charges(input.db, input.familyId, dayKey(input.now, settings.resetZone), input.userId) -
        draftCharges(input.db, input.familyId, input.now, settings.resetZone, input.userId),
    ),
    resetsAt: nextReset(input.now, settings.resetZone).toISOString(),
  };
}

export function familyDayTotal(db: Db, familyId: string, now: Date, defaults: BudgetDefaults): number {
  const settings = getBudgetSettings(db, familyId, defaults);
  return charges(db, familyId, dayKey(now, settings.resetZone)) + draftCharges(db, familyId, now, settings.resetZone);
}

export function platformRemaining(db: Db, familyId: string, now: Date, defaults: BudgetDefaults): number {
  const settings = getBudgetSettings(db, familyId, defaults);
  return Math.max(0, settings.platformCapMicroUsd - familyDayTotal(db, familyId, now, defaults));
}
