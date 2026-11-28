import type { VoiceTarget } from '@ogm/contracts';
import { schema } from '@ogm/db';
import { and, eq } from 'drizzle-orm';

import type { AppDeps } from '../app/types.js';
import { roleForEmail } from '../auth/allow-list.js';
import { gameDrafts } from '../new-game/drafts.js';

export async function hasCurrentCreatorAccess(deps: AppDeps, target: VoiceTarget): Promise<boolean> {
  const email = await deps.registry.userDirectory?.emailForUser(target.creator_id);
  const role = email ? roleForEmail(deps.db, email) : null;
  if (role !== 'maker' && role !== 'admin') return false;
  const draft = target.kind === 'scope' ? gameDrafts.get(deps.db, target.session_id) : undefined;
  const game =
    draft?.id === target.game_id
      ? { ownerId: draft.creatorId, familyId: draft.familyId }
      : deps.db.select().from(schema.games).where(eq(schema.games.id, target.game_id)).get();
  if (!game || game.ownerId !== target.creator_id) return false;
  return !!deps.db
    .select()
    .from(schema.familyMembers)
    .where(and(eq(schema.familyMembers.familyId, game.familyId), eq(schema.familyMembers.userId, target.creator_id)))
    .get();
}
