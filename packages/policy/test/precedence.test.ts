import { describe, expect, it } from 'vitest';

import { authorize, type Actor } from '../src/index.js';

const creator: Actor = {
  userId: 'creator',
  familyId: 'family-a',
  platformRole: 'none',
  capability: 'creator',
};
const admin: Actor = { ...creator, userId: 'admin', platformRole: 'admin' };
const maintainer: Actor = { ...creator, userId: 'maintainer', platformRole: 'maintainer' };

describe('deny-wins precedence', () => {
  it('takes editing away from an owner demoted to player-only and gives it back on promotion', () => {
    // Capability is read per request, so a demotion must stop edits on the owner's own game, not only new games.
    const own = { familyId: 'family-a', ownerId: creator.userId, visibility: 'listed' } as const;
    const player: Actor = { ...creator, capability: 'player' };
    for (const action of ['game.edit', 'game.publish', 'job.edit', 'job.cancel', 'game.fork', 'game.delist'] as const)
      expect(authorize(player, action, own)).toEqual({ ok: false, reason: 'creator_required' });
    expect(authorize(player, 'game.play', own).ok).toBe(false);
    expect(authorize(player, 'game.play', { ...own, granted: true }).ok).toBe(true);
    expect(authorize(creator, 'game.edit', own).ok).toBe(true);
  });
  it('denies cross-family actions even for a maintainer with audit enabled', () => {
    expect(
      authorize(maintainer, 'game.edit', {
        familyId: 'family-b',
        ownerId: 'another-user',
        audit: true,
      }),
    ).toEqual({ ok: false, reason: 'cross_family' });
  });

  it('requires audit for a maintainer helping with another owner game', () => {
    const resource = { familyId: 'family-a', ownerId: 'another-user' };
    expect(authorize(maintainer, 'game.edit', resource)).toEqual({ ok: false, reason: 'audit_required' });
    expect(authorize(maintainer, 'game.edit', { ...resource, audit: true })).toEqual({ ok: true, reason: 'audited' });
  });

  it('fails closed when an owner action omits the owner', () => {
    expect(authorize(maintainer, 'game.publish', { familyId: 'family-a', audit: true })).toEqual({
      ok: false,
      reason: 'owner_required',
    });
  });

  it('does not let an admin edit another adult game', () => {
    expect(authorize(admin, 'game.edit', { familyId: 'family-a', ownerId: 'creator' })).toEqual({
      ok: false,
      reason: 'not_owner',
    });
  });

  it('lets creators invite players or room guests but not family members', () => {
    const base = { familyId: 'family-a' };
    expect(authorize(creator, 'member.invite', { ...base, inviteKind: 'play' })).toEqual({ ok: true });
    expect(authorize(creator, 'member.invite', { ...base, inviteKind: 'room' })).toEqual({ ok: true });
    expect(authorize(creator, 'member.invite', { ...base, inviteKind: 'member' })).toEqual({
      ok: false,
      reason: 'not_allowed',
    });
  });

  it('lets any player invite to a room they host, but not grant play access (Kevin 2026-12-09)', () => {
    const player: Actor = { ...creator, capability: 'player' };
    const base = { familyId: 'family-a' };
    expect(authorize(player, 'member.invite', { ...base, inviteKind: 'room' })).toEqual({ ok: true });
    expect(authorize(player, 'member.invite', { ...base, inviteKind: 'play' })).toEqual({
      ok: false,
      reason: 'not_allowed',
    });
  });

  it('requires ownership or an explicit grant to play a private game', () => {
    const base = { familyId: 'family-a', ownerId: 'another-user', visibility: 'private' as const };
    expect(authorize(creator, 'game.play', base)).toEqual({ ok: false, reason: 'private_game' });
    expect(authorize(creator, 'game.play', { ...base, granted: true })).toEqual({ ok: true });
    expect(authorize(creator, 'game.play', { ...base, ownerId: creator.userId })).toEqual({ ok: true });
  });

  it('requires a game grant for a player even on a listed or owned game', () => {
    const player: Actor = { ...creator, capability: 'player' };
    const game = { familyId: player.familyId, ownerId: player.userId, visibility: 'listed' as const };
    expect(authorize(player, 'game.play', game)).toEqual({ ok: false, reason: 'game_grant_required' });
    expect(authorize(player, 'game.play', { ...game, granted: true })).toEqual({ ok: true });
    expect(
      authorize(player, 'game.play', { ...game, familyId: 'another-family', visibility: 'private', granted: true }),
    ).toEqual({ ok: true });
  });

  it('restricts coming soon games to owners, admins, and grant holders', () => {
    const base = {
      familyId: 'family-a',
      ownerId: 'another-user',
      visibility: 'listed' as const,
      releaseState: 'coming_soon' as const,
    };
    expect(authorize(creator, 'game.play', base)).toEqual({ ok: false, reason: 'coming_soon' });
    expect(authorize(creator, 'game.play', { ...base, granted: true })).toEqual({ ok: true });
    expect(authorize(creator, 'game.play', { ...base, ownerId: creator.userId })).toEqual({ ok: true });
    expect(authorize(admin, 'game.play', base)).toEqual({ ok: true });
    expect(authorize(admin, 'game.play', { ...base, familyId: 'family-b' })).toEqual({ ok: true });
    expect(authorize(creator, 'game.play', { ...base, familyId: 'family-b', granted: true })).toEqual({ ok: true });
    expect(authorize(creator, 'game.play', { ...base, familyId: 'family-b' })).toEqual({
      ok: false,
      reason: 'cross_family',
    });
    expect(
      authorize(creator, 'game.play', { ...base, familyId: 'family-b', releaseState: 'released', granted: true }),
    ).toEqual({ ok: true });
    expect(authorize(creator, 'game.edit', { ...base, familyId: 'family-b', granted: true })).toEqual({
      ok: false,
      reason: 'cross_family',
    });
  });

  it('fails closed when game visibility or invitation kind is missing', () => {
    expect(
      authorize(creator, 'game.play', {
        familyId: 'family-a',
        visibility: 'listed',
        releaseState: 'invalid' as 'released',
      }),
    ).toEqual({ ok: false, reason: 'release_state_invalid' });
    expect(authorize(creator, 'game.play', { familyId: 'family-a', ownerId: creator.userId })).toEqual({
      ok: false,
      reason: 'visibility_required',
    });
    expect(authorize(admin, 'member.invite', { familyId: 'family-a' })).toEqual({
      ok: false,
      reason: 'invite_kind_required',
    });
  });
});
