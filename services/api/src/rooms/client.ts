import { HttpError } from '../app/errors.js';
import type { AppDeps } from '../app/types.js';

type CreateRelayRoom = {
  gameId: string;
  branchId: string;
  buildId: string;
  ownerId: string;
  maxPlayers: number;
  protocol?: 1 | 2;
  teams?: 'none' | 'alternate';
  spectators?: 'off' | 'on';
  pauseOnDisconnect?: boolean;
  rulesetHash?: string;
  mode?: string;
};

type RevokeRelayRoom = { jti?: string; userId?: string };

/* The room service runs on a host at load 70-100; its room create regularly needs more than 2 s there (core #2370).
   The app's proxy allows 26 s. */
export const ROOMS_REQUEST_TIMEOUT_MS = 10_000;

async function request(
  deps: AppDeps,
  path: string,
  body: CreateRelayRoom | RevokeRelayRoom,
  fetchImpl: typeof fetch,
): Promise<Response> {
  try {
    return await fetchImpl(`${deps.config.roomsInternalUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${deps.config.roomsInternalSecret}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ROOMS_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(503, 'rooms_unavailable');
  }
}

export async function createRelayRoom(
  deps: AppDeps,
  body: CreateRelayRoom,
  fetchImpl: typeof fetch,
): Promise<{ roomId: string }> {
  const response = await request(deps, '/internal/rooms', body, fetchImpl);
  if (!response.ok) throw new HttpError(503, 'rooms_unavailable');
  const result = (await response.json().catch(() => null)) as { roomId?: unknown } | null;
  if (typeof result?.roomId !== 'string' || result.roomId.length === 0) {
    throw new HttpError(502, 'rooms_invalid_response');
  }
  return { roomId: result.roomId };
}

export async function relayRoomOptions(
  deps: AppDeps,
  roomId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{
  protocol: number;
  mode: string;
  teams: string;
  spectators: string;
  pauseOnDisconnect: boolean;
  rulesetHash: string;
}> {
  let response: Response;
  try {
    response = await fetchImpl(
      `${deps.config.roomsInternalUrl.replace(/\/$/, '')}/internal/rooms/${encodeURIComponent(roomId)}/options`,
      {
        headers: { authorization: `Bearer ${deps.config.roomsInternalSecret}` },
        signal: AbortSignal.timeout(ROOMS_REQUEST_TIMEOUT_MS),
      },
    );
  } catch {
    throw new HttpError(503, 'rooms_unavailable');
  }
  if (!response.ok) throw new HttpError(503, 'rooms_unavailable');
  const value = (await response.json().catch(() => null)) as {
    protocol?: unknown;
    mode?: unknown;
    teams?: unknown;
    spectators?: unknown;
    pauseOnDisconnect?: unknown;
    rulesetHash?: unknown;
  } | null;
  if (
    !value ||
    typeof value.protocol !== 'number' ||
    typeof value.mode !== 'string' ||
    typeof value.teams !== 'string' ||
    typeof value.spectators !== 'string' ||
    typeof value.pauseOnDisconnect !== 'boolean' ||
    typeof value.rulesetHash !== 'string'
  )
    throw new HttpError(502, 'rooms_invalid_response');
  return {
    protocol: value.protocol,
    mode: value.mode,
    teams: value.teams,
    spectators: value.spectators,
    pauseOnDisconnect: value.pauseOnDisconnect,
    rulesetHash: value.rulesetHash,
  };
}

export async function revokeRelayRoom(
  deps: AppDeps,
  roomId: string,
  body: RevokeRelayRoom,
  fetchImpl: typeof fetch,
): Promise<void> {
  const response = await request(deps, `/internal/rooms/${encodeURIComponent(roomId)}/revoke`, body, fetchImpl);
  if (response.status === 404) throw new HttpError(404, 'room_not_found');
  if (!response.ok) throw new HttpError(503, 'rooms_unavailable');
}

export async function invalidateRelayRoomUser(
  deps: AppDeps,
  roomId: string,
  userId: string,
  fetchImpl: typeof fetch,
): Promise<void> {
  const response = await request(
    deps,
    `/internal/rooms/${encodeURIComponent(roomId)}/invalidate-user`,
    { userId },
    fetchImpl,
  );
  if (!response.ok) throw new HttpError(503, 'rooms_unavailable');
}
