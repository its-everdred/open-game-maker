/** A health check uses a separate, explicitly provisioned session for each role. */
export const HEALTH_ROLES = ['owner', 'player', 'family'] as const;
export const HEALTH_DEVICES = ['iphone', 'android'] as const;

export type CaptureInterval = { startedAtMs: number; endedAtMs: number; error: 'timeout' | 'other' | null };

/** Include body reads queued while earlier reads are still settling. */
export async function drainHealthResponseReadings(readings: Promise<void>[]): Promise<void> {
  let consumed = 0;
  while (consumed < readings.length) {
    const pending = readings.slice(consumed);
    consumed += pending.length;
    await Promise.all(pending);
  }
}

/** Preserve the early probe window and the most recent capture attempts. */
export function recordCaptureInterval(intervals: CaptureInterval[], interval: CaptureInterval): void {
  intervals.push(interval);
  if (intervals.length > 4096) intervals.splice(2048, 1);
}

/** Retain a bounded failure category without recording Playwright error text or URLs. */
export async function healthCaptureFrame(
  screenshot: () => Promise<Buffer>,
): Promise<{ image?: Buffer; error: 'timeout' | 'other' | null }> {
  try {
    return { image: await screenshot(), error: null };
  } catch (error) {
    return { error: error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'other' };
  }
}

/** Preserve infrastructure errors so the health runner can classify them as incomplete. */
export function healthMenuError(error: unknown, browserDeadline: boolean): unknown {
  if (browserDeadline || !(error instanceof Error) || error.name !== 'TimeoutError') return error;
  return new Error('the host menu button is covered or not actionable');
}

export function healthFrameReady(
  trace: readonly { dir: string; t: string }[],
  spread: number,
  minimumSpread: number,
  loadingVisible: boolean,
): boolean {
  return (
    Number.isFinite(spread) &&
    spread >= minimumSpread &&
    !loadingVisible &&
    trace.some((entry) => entry.dir === 'in' && entry.t === 'ready') &&
    trace.some((entry) => entry.dir === 'in' && (entry.t === 'load.done' || entry.t === 'load.frame'))
  );
}

/** Recognize read-only probes that legitimately fail for this session and game. */
export function expectedHealthHttpError(
  role: string,
  method: string,
  raw: string,
  app: string,
  status: number,
  gameId: string,
  releaseGate: boolean,
  actualRole?: string,
  errorCode?: string,
): boolean {
  try {
    const url = new URL(raw);
    return (
      url.origin === new URL(app).origin &&
      ((role === 'family' &&
        actualRole === 'family' &&
        method === 'GET' &&
        ((status === 403 && errorCode === 'forbidden' && url.pathname === '/api/v1/me/commands') ||
          (status === 401 &&
            errorCode === 'fresh_sign_in_required' &&
            [
              '/api/v1/me/core-commands',
              '/api/v1/me/executor/thread',
              '/api/v1/jobs',
              '/api/v1/energy',
              `/api/v1/games/${gameId}/commands`,
            ].includes(url.pathname)))) ||
        (method === 'POST' &&
          status === 403 &&
          actualRole === 'qa' &&
          url.pathname === `/api/v1/games/${gameId}/play`) ||
        (method === 'GET' &&
          ((status === 403 && ['/api/v1/me/core-commands', '/api/v1/me/executor/thread'].includes(url.pathname)) ||
            ((role === 'player' || role === 'family') &&
              status === 403 &&
              ['/api/v1/jobs', `/api/v1/games/${gameId}/commands`].includes(url.pathname)) ||
            (status === 404 && !releaseGate && url.pathname === `/api/v1/games/${gameId}/published`))))
    );
  } catch {
    return false;
  }
}

export function redactHealthText(value: string): string {
  return value.replace(/(\/(?:d\/[^/\s"?]+\/[^/\s"?]+|p\/[^/\s"?]+)\/)[^/\s"?]+/gu, '$1<redacted>');
}

export function healthRoleMatches(
  role: string,
  me: { user?: { id?: string }; capability?: string; platformRole?: string; family?: { id?: string } | null },
  game: { ownerId?: string; familyId?: string },
): boolean {
  if (!me.user?.id || !game.ownerId || !game.familyId) return false;
  if (role === 'owner') return me.platformRole === 'qa' || (me.capability === 'creator' && me.user.id === game.ownerId);
  if (me.platformRole === 'qa') return false;
  if (role === 'player') return me.capability === 'player';
  return role === 'family' && me.family?.id === game.familyId && me.user.id !== game.ownerId;
}

/** Paths in diagnostics must not expose scoped artifact grants or query-string credentials. */
export function healthResource(raw: string): string {
  try {
    const url = new URL(raw);
    const path = url.pathname
      .replace(/(\/(?:d\/[^/]+\/[^/]+|p\/[^/]+)\/)[^/]+/gu, '$1<redacted>')
      .replace(/(\/api\/v1\/(?:invites|join)\/)[^/]+/giu, '$1<redacted>');
    return `${url.origin}${path}`;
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
