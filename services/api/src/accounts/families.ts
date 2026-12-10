import { randomUUID } from 'node:crypto';

import type { Principal } from '@ogm/contracts';
import type { Db } from '@ogm/db';
import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';

import type { Actor, Authorization } from '@ogm/policy';

import { HttpError } from '../app/errors.js';

type UserPrincipal = Extract<Principal, { kind: 'user' }>;

export function actorFromPrincipal(principal: UserPrincipal): Actor {
  return {
    userId: principal.userId,
    familyId: principal.familyId,
    platformRole: principal.platformRole,
    capability: principal.capability,
  };
}

export function requireAuthorization(result: Authorization): void {
  if (!result.ok) throw new HttpError(403, result.reason);
}

// Only the QA account still gets a family, until Principal drops familyId (core#2272).
export function createFamily(db: Db, input: { userId: string; name: string; now?: string }) {
  const existing = db
    .select({ familyId: schema.familyMembers.familyId })
    .from(schema.familyMembers)
    .where(eq(schema.familyMembers.userId, input.userId))
    .get();
  if (existing) throw new HttpError(409, 'already_in_family');

  const family = {
    id: `f_${randomUUID()}`,
    name: input.name,
    ownerUserId: input.userId,
    createdAt: input.now ?? new Date().toISOString(),
  };
  db.transaction((tx) => {
    tx.insert(schema.families).values(family).run();
    tx.insert(schema.familyMembers)
      .values({
        familyId: family.id,
        userId: input.userId,
        role: 'owner',
        capability: 'creator',
        joinedAt: family.createdAt,
      })
      .run();
  });
  return { id: family.id, name: family.name };
}
