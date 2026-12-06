import { describe, expect, it } from 'vitest';

import { schema } from '@ogm/db';

import { isAllowedEmail, removeAllowedUser, signInRoleForEmail } from '../src/auth/allow-list.js';
import { makeDeps } from './helpers.js';

// A family invitation must let the invitee sign in: the join link sends them to the sign-in screen,
// and an address that is not allowed gets no sign-in email (an invited player saw nothing arrive).
const NOW = Date.parse('2026-12-03T15:00:00.000Z');

function seed(invite: { email: string; expiresAt?: string; acceptedAt?: string; revokedAt?: string }) {
  const deps = makeDeps();
  const at = new Date(NOW).toISOString();
  deps.db.insert(schema.families).values({ id: 'f_1', name: 'Family', ownerUserId: 'u_1', createdAt: at }).run();
  deps.db
    .insert(schema.invitations)
    .values({
      id: 'i_1',
      familyId: 'f_1',
      kind: 'member',
      email: invite.email,
      tokenHash: 'h',
      capability: 'player',
      inviterId: 'u_1',
      expiresAt: invite.expiresAt ?? new Date(NOW + 3_600_000).toISOString(),
      acceptedAt: invite.acceptedAt ?? null,
      revokedAt: invite.revokedAt ?? null,
      createdAt: at,
    })
    .run();
  return deps;
}

describe('sign-in for invited addresses', () => {
  it('lets an open invitation sign in as a player, case-insensitively', () => {
    const deps = seed({ email: 'invitee@example.com' });
    expect(isAllowedEmail(deps.db, 'Invitee@Example.com', NOW)).toBe(true);
    expect(signInRoleForEmail(deps.db, 'invitee@example.com', NOW)).toBe('player');
  });

  it('refuses addresses whose invitation expired, was revoked, or never existed', () => {
    expect(
      isAllowedEmail(
        seed({ email: 'a@example.com', expiresAt: new Date(NOW - 1).toISOString() }).db,
        'a@example.com',
        NOW,
      ),
    ).toBe(false);
    expect(
      isAllowedEmail(seed({ email: 'a@example.com', revokedAt: new Date(NOW).toISOString() }).db, 'a@example.com', NOW),
    ).toBe(false);
    expect(isAllowedEmail(seed({ email: 'a@example.com' }).db, 'stranger@example.com', NOW)).toBe(false);
  });

  it('does not let an accepted invitation stand in for the allow list once the address is removed', () => {
    const deps = seed({ email: 'a@example.com', acceptedAt: new Date(NOW).toISOString() });
    removeAllowedUser(deps.db, 'a@example.com');
    expect(isAllowedEmail(deps.db, 'a@example.com', NOW)).toBe(false);
  });
});
