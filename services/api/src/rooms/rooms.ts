import type { Principal, RoomPin } from '@ogm/contracts';
import { LIMITS } from '@ogm/contracts';
import { schema } from '@ogm/db';
import { authorize } from '@ogm/policy';
import { signGrant } from '@ogm/room-protocol';
import { and, eq, isNull } from 'drizzle-orm';

import { actorFromPrincipal, requireAuthorization } from '../accounts/actor.js';
import { HttpError } from '../app/errors.js';
import type { AppDeps } from '../app/types.js';
import { createInvitation } from '../invites/invites.js';
import { hashOf } from '../invites/tokens.js';
import { getGameAccess, hasGameGrant, requireGameVisibility } from '../games/games.js';
import { createRelayRoom, invalidateRelayRoomUser, relayRoomOptions, revokeRelayRoom } from './client.js';

const ROOM_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type UserPrincipal = Extract<Principal, { kind: 'user' }>;
type RoomRow = typeof schema.rooms.$inferSelect;
type RoomGrantResponse = {
  roomId: string;
  grant: string;
  pin: RoomPin;
  roomsUrl: string;
};

const pendingCreations = new WeakMap<AppDeps, Map<string, Promise<RoomRow>>>();

function pendingFor(deps: AppDeps): Map<string, Promise<RoomRow>> {
  const existing = pendingCreations.get(deps);
  if (existing) return existing;
  const created = new Map<string, Promise<RoomRow>>();
  pendingCreations.set(deps, created);
  return created;
}

/** The room's host: whoever created it. Any player who may play the game can host its rooms (Kevin, 2026-12-09). */
function requireRoomOwner(room: RoomRow, principal: UserPrincipal): void {
  if (room.ownerId !== principal.userId) throw new HttpError(403, 'not_owner');
}

type GameRow = typeof schema.games.$inferSelect;

/** The right to play a game, shared by hosting and joining its rooms. */
// A room is open to anyone who may play its game: no family or friends gate (core#2270).
function requirePlayAccess(deps: AppDeps, principal: UserPrincipal, game: GameRow): void {
  const actor = actorFromPrincipal(principal);
  requireGameVisibility(game, actor);
  requireAuthorization(
    authorize(actor, 'game.play', {
      ownerId: game.ownerId,
      visibility: game.visibility,
      releaseState: game.releaseState,
      granted: hasGameGrant(deps.db, game.id, principal.userId),
      gameAccess: getGameAccess(deps.db, game.id, principal.userId),
    }),
  );
}

function requireName(name: string): string {
  const normalized = name.trim();
  if (!normalized || normalized.length > 40) throw new HttpError(503, 'display_name_unavailable');
  return normalized;
}

function roomsUrl(deps: AppDeps): string {
  return `${deps.config.publicOrigin.replace(/\/$/, '')}/ws/rooms`;
}

async function grantResponse(
  deps: AppDeps,
  room: RoomRow,
  userId: string,
  role: 'owner' | 'player',
  displayName: string,
  nowMs: number,
): Promise<RoomGrantResponse> {
  if (room.endedAt) throw new HttpError(410, 'room_ended');
  return {
    roomId: room.id,
    grant: await signGrant(
      { sub: userId, roomId: room.id, gameId: room.gameId, role, name: requireName(displayName) },
      deps.config.roomGrantSecret,
      nowMs,
    ),
    pin: { gameId: room.gameId, branchId: room.branchId, buildId: room.buildId },
    roomsUrl: roomsUrl(deps),
  };
}

export async function createRoom(
  deps: AppDeps,
  principal: UserPrincipal,
  input: {
    gameId: string;
    branchId: string;
    buildId: string;
    maxPlayers?: number;
    protocol?: 1 | 2;
    teams?: 'none' | 'alternate';
    spectators?: 'off' | 'on';
    pauseOnDisconnect?: boolean;
    rulesetHash?: string;
    mode?: string;
    requireMatch?: boolean;
  },
  nowMs = Date.now(),
  fetchImpl: typeof fetch = fetch,
): Promise<RoomGrantResponse> {
  const game = deps.db.select().from(schema.games).where(eq(schema.games.id, input.gameId)).get();
  if (!game) throw new HttpError(404, 'game_not_found');
  /* "Any player can host and any other player can join" (Kevin, 2026-12-09): hosting needs only the right to play,
   * checked exactly as joining checks it. The host owns the room, never the game. */
  requirePlayAccess(deps, principal, game);

  const existing = deps.db
    .select()
    .from(schema.rooms)
    .where(
      and(
        eq(schema.rooms.gameId, input.gameId),
        eq(schema.rooms.branchId, input.branchId),
        eq(schema.rooms.ownerId, principal.userId),
        isNull(schema.rooms.endedAt),
      ),
    )
    .get();
  if (existing) {
    /* A room the relay lost (a restart, a crash) without its ended callback stays open here; reusing it failed every
       later create for this host and game (core #2370). End it and create a fresh one. */
    const options = await relayRoomOptions(deps, existing.id, fetchImpl);
    if (options) {
      if (input.requireMatch) {
        checkRow(existing);
        checkOptions(options);
      }
      return grantResponse(deps, existing, principal.userId, 'owner', principal.displayName, nowMs);
    }
    recordRoomEnded(deps, existing.id, { reason: 'relay_gone', endedAt: new Date(nowMs).toISOString() });
  }

  const key = `${input.gameId}\0${input.branchId}\0${principal.userId}`;
  const pending = pendingFor(deps);
  let creation = pending.get(key);
  const sharedCreation = creation !== undefined;
  if (!creation) {
    creation = (async () => {
      const maxPlayers = Math.min(
        Math.max(Math.floor(input.maxPlayers ?? LIMITS.maxPlayersDefault), 1),
        LIMITS.maxPlayersCeiling,
      );
      const created = await createRelayRoom(
        deps,
        {
          gameId: input.gameId,
          branchId: input.branchId,
          buildId: input.buildId,
          ownerId: principal.userId,
          maxPlayers,
          ...(input.protocol === undefined ? {} : { protocol: input.protocol }),
          ...(input.teams === undefined ? {} : { teams: input.teams }),
          ...(input.spectators === undefined ? {} : { spectators: input.spectators }),
          ...(input.pauseOnDisconnect === undefined ? {} : { pauseOnDisconnect: input.pauseOnDisconnect }),
          ...(input.rulesetHash === undefined ? {} : { rulesetHash: input.rulesetHash }),
          ...(input.mode === undefined ? {} : { mode: input.mode }),
        },
        fetchImpl,
      );
      const room: RoomRow = {
        id: created.roomId,
        gameId: input.gameId,
        branchId: input.branchId,
        buildId: input.buildId,
        ownerId: principal.userId,
        maxPlayers,
        createdAt: new Date(nowMs).toISOString(),
        endedAt: null,
        endReason: null,
      };
      deps.db.insert(schema.rooms).values(room).run();
      return room;
    })();
    pending.set(key, creation);
  }
  let room: RoomRow;
  try {
    room = await creation;
  } finally {
    if (pending.get(key) === creation) pending.delete(key);
  }
  if (sharedCreation && input.requireMatch) {
    checkRow(room);
    const options = await relayRoomOptions(deps, room.id, fetchImpl);
    if (!options) throw new HttpError(503, 'rooms_unavailable');
    checkOptions(options);
  }
  return grantResponse(deps, room, principal.userId, 'owner', principal.displayName, nowMs);

  function checkRow(room: RoomRow): void {
    const maxPlayers = Math.min(
      Math.max(Math.floor(input.maxPlayers ?? LIMITS.maxPlayersDefault), 1),
      LIMITS.maxPlayersCeiling,
    );
    if (room.buildId !== input.buildId || room.maxPlayers !== maxPlayers)
      throw new HttpError(409, 'room_options_mismatch');
  }

  function checkOptions(options: NonNullable<Awaited<ReturnType<typeof relayRoomOptions>>>): void {
    if (
      options.protocol !== (input.protocol ?? 1) ||
      options.mode !== (input.mode ?? 'host') ||
      options.teams !== (input.teams ?? 'none') ||
      options.spectators !== (input.spectators ?? 'off') ||
      options.pauseOnDisconnect !== (input.pauseOnDisconnect ?? true) ||
      options.rulesetHash !== (input.rulesetHash ?? '')
    )
      throw new HttpError(409, 'room_options_mismatch');
  }
}

export async function createRoomInvitation(
  deps: AppDeps,
  principal: UserPrincipal,
  roomId: string,
  input: { email?: string },
  nowMs = Date.now(),
): Promise<{ url: string; expiresAt: string }> {
  const room = deps.db.select().from(schema.rooms).where(eq(schema.rooms.id, roomId)).get();
  if (!room) throw new HttpError(404, 'room_not_found');
  requireRoomOwner(room, principal);
  if (room.endedAt) throw new HttpError(410, 'room_ended');

  const created = await createInvitation(
    deps,
    actorFromPrincipal(principal),
    { kind: 'room', email: input.email, gameId: room.gameId, roomId },
    { nowMs, ttlMs: ROOM_INVITE_TTL_MS, delivery: 'link' },
  );
  return { url: `${deps.config.appOrigin.replace(/\/$/, '')}/join/${created.token}`, expiresAt: created.expiresAt };
}

export async function joinRoom(
  deps: AppDeps,
  principal: UserPrincipal,
  token: string,
  nowMs = Date.now(),
  expectedPin?: { gameId: string; branchId: string; buildId: string },
): Promise<RoomGrantResponse> {
  const invitation = deps.db
    .select()
    .from(schema.invitations)
    .where(eq(schema.invitations.tokenHash, hashOf(token)))
    .get();
  if (!invitation || invitation.kind !== 'room' || !invitation.gameId || !invitation.roomId) {
    throw new HttpError(410, 'invite_gone');
  }
  if (invitation.revokedAt || Date.parse(invitation.expiresAt) <= nowMs) throw new HttpError(410, 'invite_gone');
  if (invitation.acceptedAt && invitation.acceptedBy !== principal.userId) throw new HttpError(410, 'invite_gone');

  const room = deps.db.select().from(schema.rooms).where(eq(schema.rooms.id, invitation.roomId)).get();
  if (!room || room.gameId !== invitation.gameId) throw new HttpError(410, 'invite_gone');
  if (room.endedAt) throw new HttpError(410, 'room_ended');
  if (
    expectedPin &&
    (room.gameId !== expectedPin.gameId ||
      room.branchId !== expectedPin.branchId ||
      room.buildId !== expectedPin.buildId)
  ) {
    throw new HttpError(409, 'room_pin_mismatch');
  }
  const game = deps.db.select().from(schema.games).where(eq(schema.games.id, room.gameId)).get();
  if (!game) throw new HttpError(410, 'invite_gone');
  requirePlayAccess(deps, principal, game);

  if (invitation.email) {
    const directory = deps.registry.userDirectory;
    if (!directory) throw new HttpError(503, 'user_directory_unavailable');
    const email = await directory.emailForUser(principal.userId);
    if (!email) throw new HttpError(503, 'user_directory_unavailable');
    if (email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new HttpError(403, 'invite_email_mismatch');
    }
  }

  deps.db.transaction((tx) => {
    if (game.ownerId !== principal.userId && getGameAccess(tx, game.id, principal.userId) === 'hide') {
      throw new HttpError(403, 'game_hidden');
    }
    const fresh = tx.select().from(schema.invitations).where(eq(schema.invitations.id, invitation.id)).get();
    if (!fresh || fresh.revokedAt || Date.parse(fresh.expiresAt) <= nowMs) throw new HttpError(410, 'invite_gone');
    if (fresh.acceptedAt && fresh.acceptedBy !== principal.userId) throw new HttpError(410, 'invite_gone');

    const existing = tx
      .select()
      .from(schema.roomMembers)
      .where(and(eq(schema.roomMembers.roomId, room.id), eq(schema.roomMembers.userId, principal.userId)))
      .get();
    if (existing?.revokedAt) throw new HttpError(403, 'membership_revoked');
    const acceptedAt = fresh.acceptedAt ?? new Date(nowMs).toISOString();
    if (!fresh.acceptedAt) {
      tx.update(schema.invitations)
        .set({ acceptedAt, acceptedBy: principal.userId })
        .where(and(eq(schema.invitations.id, fresh.id), isNull(schema.invitations.acceptedAt)))
        .run();
    }
    if (!existing) {
      tx.insert(schema.roomMembers)
        .values({ roomId: room.id, userId: principal.userId, invitationId: fresh.id, joinedAt: acceptedAt })
        .run();
    }
  });

  return grantResponse(deps, room, principal.userId, 'player', principal.displayName, nowMs);
}

export async function freshRoomGrant(
  deps: AppDeps,
  principal: UserPrincipal,
  roomId: string,
  nowMs = Date.now(),
): Promise<RoomGrantResponse> {
  const room = deps.db.select().from(schema.rooms).where(eq(schema.rooms.id, roomId)).get();
  if (!room) throw new HttpError(404, 'room_not_found');
  if (principal.capability === 'player') {
    const game = deps.db.select().from(schema.games).where(eq(schema.games.id, room.gameId)).get();
    if (!game) throw new HttpError(404, 'game_not_found');
    requireAuthorization(
      authorize(actorFromPrincipal(principal), 'game.play', {
        ownerId: game.ownerId,
        visibility: game.visibility,
        releaseState: game.releaseState,
        granted: hasGameGrant(deps.db, game.id, principal.userId),
        gameAccess: getGameAccess(deps.db, game.id, principal.userId),
      }),
    );
  }
  if (room.ownerId === principal.userId) {
    requireRoomOwner(room, principal);
    return grantResponse(deps, room, principal.userId, 'owner', principal.displayName, nowMs);
  }
  if (getGameAccess(deps.db, room.gameId, principal.userId) === 'hide') throw new HttpError(403, 'game_hidden');
  const member = deps.db
    .select()
    .from(schema.roomMembers)
    .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.userId, principal.userId)))
    .get();
  if (!member || member.revokedAt) throw new HttpError(403, 'not_room_member');
  return grantResponse(deps, room, principal.userId, 'player', principal.displayName, nowMs);
}

export async function invalidateGameRoomAccess(
  deps: AppDeps,
  gameId: string,
  userId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const rooms = deps.db
    .select()
    .from(schema.rooms)
    .where(and(eq(schema.rooms.gameId, gameId), isNull(schema.rooms.endedAt)))
    .all();
  await Promise.all(rooms.map((room) => invalidateRelayRoomUser(deps, room.id, userId, fetchImpl)));
}

export async function revokeRoomAccess(
  deps: AppDeps,
  principal: UserPrincipal,
  roomId: string,
  input: { jti?: string; userId?: string },
  nowMs = Date.now(),
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const room = deps.db.select().from(schema.rooms).where(eq(schema.rooms.id, roomId)).get();
  if (!room) throw new HttpError(404, 'room_not_found');
  requireRoomOwner(room, principal);
  if (room.endedAt) throw new HttpError(410, 'room_ended');
  await revokeRelayRoom(deps, roomId, input, fetchImpl);
  if (input.userId) {
    deps.db
      .update(schema.roomMembers)
      .set({ revokedAt: new Date(nowMs).toISOString() })
      .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.userId, input.userId)))
      .run();
  }
}

export function recordRoomEnded(deps: AppDeps, roomId: string, input: { reason: string; endedAt: string }): void {
  const room = deps.db.select().from(schema.rooms).where(eq(schema.rooms.id, roomId)).get();
  if (!room) throw new HttpError(404, 'room_not_found');
  if (room.endedAt) return;
  deps.db
    .update(schema.rooms)
    .set({ endedAt: input.endedAt, endReason: input.reason })
    .where(and(eq(schema.rooms.id, roomId), isNull(schema.rooms.endedAt)))
    .run();
}
