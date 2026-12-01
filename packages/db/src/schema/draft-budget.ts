import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { families } from './accounts.js';

// Kept after draft deletion: its full cap remains charged until the day its worker has stopped.
export const draftBudget = sqliteTable(
  'draft_budget',
  {
    draftId: text('draft_id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    capMicroUsd: integer('cap_micro_usd').notNull(),
    startedAt: text('started_at').notNull(),
    settledAt: text('settled_at'),
  },
  (table) => [
    index('draft_budget_owner').on(table.familyId, table.userId),
    check('draft_budget_cap', sql`${table.capMicroUsd} > 0`),
  ],
);
