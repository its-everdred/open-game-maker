import type { Context } from 'hono';

import { HttpError } from '../app/errors.js';
import { requirePrincipal } from '../app/principal.js';
import type { ApiBindings } from '../app/types.js';
import { hasCreatorMembership } from '../artifacts/grants.js';
import { isReviewAdmin } from '../games/review-admin.js';

// Command answers can steer an agent and are reserved for the configured instance owner.
export function requireCommandOwner(c: Context<ApiBindings>): void {
  const user = requirePrincipal(c, ['user']);
  if (!c.get('agentAuthenticated')) throw new HttpError(401, 'fresh_sign_in_required');
  const deps = c.get('deps');
  if (
    user.capability !== 'creator' ||
    !deps.config.instanceOwnerId ||
    user.userId !== deps.config.instanceOwnerId ||
    (!isReviewAdmin(deps, user) && !hasCreatorMembership(deps, user.familyId, user.userId))
  ) {
    throw new HttpError(403, 'forbidden');
  }
}
