import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';
import type { AppDeps } from '../app/types.js';
import { HttpError } from '../app/errors.js';
import { allowanceRemaining, platformRemaining } from '../budget/allowance.js';
import { sizeClassRow } from '../budget/estimate.js';
import { getBudgetSettings, type BudgetDefaults } from '../budget/settings.js';
import { energySource } from '../energy/source.js';
import { energyBlock } from '../energy/view.js';
import { AdmissionRefused } from '../jobs/admission.js';
import { createHeldRecord, type NewRecord } from './held-store.js';

type Input = NewRecord & { familyId: string };

// Reuse the existing conservative draft charge: a conversation keeps its full
// cap in the allowance and Energy views until the worker is known to stop.
// The caller must authorize edit access before entering this transaction.
export function reserveHeldConversation(
  deps: Pick<AppDeps, 'db' | 'sqlite'>,
  input: Input,
  defaults: BudgetDefaults,
  now = new Date(),
) {
  return deps.sqlite
    .transaction(() => {
      const game = deps.db
        .select({ familyId: schema.games.familyId })
        .from(schema.games)
        .where(eq(schema.games.id, input.gameId))
        .get();
      if (!game || game.familyId !== input.familyId) throw new HttpError(404, 'game_not_found');
      const existing = deps.sqlite
        .prepare('SELECT id FROM agent_conversations WHERE creator_id = ? AND idempotency_key = ?')
        .get(input.creatorId, input.idempotencyKey) as { id: string } | undefined;
      if (existing) {
        const conversation = createHeldRecord(deps.sqlite, input);
        const budget = deps.db
          .select()
          .from(schema.draftBudget)
          .where(eq(schema.draftBudget.draftId, conversation.id))
          .get();
        if (!budget || budget.settledAt !== null) throw new HttpError(409, 'conversation_budget_unavailable');
        return { conversation, capMicroUsd: budget.capMicroUsd };
      }
      const settings = getBudgetSettings(deps.db, input.familyId, defaults);
      const cap = Math.round(
        sizeClassRow(deps.db, input.kind === 'repair' ? 'repair' : 'feature', 'small').p80MicroUsd *
          settings.hardCapMultiplier,
      );
      const allowance = allowanceRemaining({
        db: deps.db,
        familyId: input.familyId,
        userId: input.creatorId,
        now,
        defaults,
      });
      const remaining = Math.min(
        allowance.remainingMicroUsd,
        platformRemaining(deps.db, input.familyId, now, defaults),
      );
      if (!Number.isSafeInteger(cap) || cap <= 0 || cap > remaining)
        throw new AdmissionRefused({
          error: 'allowance_exceeded',
          remainingMicroUsd: remaining,
          resetsAt: allowance.resetsAt,
          offers: ['ask_admin'],
        });
      const block = energyBlock(energySource({ db: deps.db, zone: defaults.resetZone }).snapshot(now), cap);
      if (block)
        throw new AdmissionRefused({
          error: 'energy_limit_reached',
          remainingMicroUsd: 0,
          resetsAt: block.resetsAt,
          offers: ['ask_admin'],
          window: block.window,
        });
      const conversation = createHeldRecord(deps.sqlite, input);
      deps.db
        .insert(schema.draftBudget)
        .values({
          draftId: conversation.id,
          familyId: input.familyId,
          userId: input.creatorId,
          capMicroUsd: cap,
          startedAt: now.toISOString(),
        })
        .run();
      return { conversation, capMicroUsd: cap };
    })
    .immediate();
}
