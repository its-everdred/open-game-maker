import type { Principal } from '@ogm/contracts';
import type { Actor, Authorization } from '@ogm/policy';

import { HttpError } from '../app/errors.js';

type UserPrincipal = Extract<Principal, { kind: 'user' }>;

export function actorFromPrincipal(principal: UserPrincipal): Actor {
  return {
    userId: principal.userId,
    platformRole: principal.platformRole,
    capability: principal.capability,
  };
}

export function requireAuthorization(result: Authorization): void {
  if (!result.ok) throw new HttpError(403, result.reason);
}
