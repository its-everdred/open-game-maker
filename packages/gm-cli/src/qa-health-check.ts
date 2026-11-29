/** A health check uses a separate, explicitly provisioned session for each role. */
export const HEALTH_ROLES = ['owner', 'player', 'family'] as const;
export const HEALTH_DEVICES = ['iphone', 'android'] as const;

export function redactHealthText(value: string): string {
  return value.replace(/(\/(?:d\/[^/\s"?]+\/[^/\s"?]+|p\/[^/\s"?]+)\/)[^/\s"?]+/gu, '$1<redacted>');
}

export function healthRoleMatches(
  role: string,
  me: { user?: { id?: string }; capability?: string; family?: { id?: string } | null },
  game: { ownerId?: string; familyId?: string },
): boolean {
  if (!me.user?.id || !game.ownerId || !game.familyId) return false;
  if (role === 'owner') return me.capability === 'creator' && me.user.id === game.ownerId;
  if (role === 'player') return me.capability === 'player';
  return role === 'family' && me.family?.id === game.familyId && me.user.id !== game.ownerId;
}

/** Paths in diagnostics must not expose scoped artifact grants or query-string credentials. */
export function healthResource(raw: string): string {
  try {
    const url = new URL(raw);
    return `${url.origin}${url.pathname.replace(/(\/(?:d\/[^/]+\/[^/]+|p\/[^/]+)\/)[^/]+/gu, '$1<redacted>')}`;
  } catch {
    return '<invalid URL>';
  }
}

/** Only failed game-host assets are game failures; unrelated third-party requests do not prove a broken build. */
export function healthAssetFailure(raw: string, gamesOrigin: string, status: number): string | undefined {
  try {
    if (new URL(raw).origin !== new URL(gamesOrigin).origin || (status !== 403 && status !== 404)) return undefined;
    return `game asset HTTP ${status}: ${healthResource(raw)}`;
  } catch {
    return undefined;
  }
}
