import { createHash } from 'node:crypto';

/** Keep grant tokens, query strings, and arbitrary asset paths out of authorization diagnostics. */
export function authorizationResource(pathname: string): string {
  const parts = pathname.split('/');
  const suffix = parts[1] === 'd' ? parts.slice(5).join('/') : parts[1] === 'a' ? parts.slice(1).join('/') : '';
  if (/^__ogm_(?:frame_observer_v2|audio_output_v2|preview_bootstrap)\.js$/u.test(suffix)) return suffix;
  if (/^a\/[a-f0-9]{64}\.[a-z0-9]{1,12}$/u.test(suffix)) return suffix;
  return `sha256:${createHash('sha256').update(suffix).digest('hex')}`;
}

export type AuthorizationDiagnostic = {
  gameId?: string;
  buildId?: string;
  resource: string;
  outcome: 'not_allowed' | 'timeout' | 'unavailable' | 'incomplete' | 'invalid_grant';
};

/** Bound journal traffic during a failed burst; summarize suppressed events at the next window. */
export function createAuthorizationLogger(
  write: (line: string) => void,
  now: () => number = Date.now,
): (diagnostic: AuthorizationDiagnostic) => void {
  let start = now();
  let suppressed = 0;
  const seen = new Map<AuthorizationDiagnostic['outcome'], Set<string>>();
  return (diagnostic) => {
    const time = now();
    if (time - start >= 30_000) {
      if (suppressed)
        write(JSON.stringify({ event: 'authorization-failures-suppressed', service: 'games-host', count: suppressed }));
      start = time;
      suppressed = 0;
      seen.clear();
    }
    const key = JSON.stringify(diagnostic);
    const outcomes = seen.get(diagnostic.outcome) ?? new Set<string>();
    if (outcomes.has(key) || outcomes.size >= 8) {
      suppressed += 1;
      return;
    }
    outcomes.add(key);
    seen.set(diagnostic.outcome, outcomes);
    write(JSON.stringify({ event: 'authorization-failed', service: 'games-host', ...diagnostic }));
  };
}
