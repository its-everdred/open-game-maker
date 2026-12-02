/** Waits before each retry: a stack restart (auto-update) or a loaded host can drop the internal API for a while. */
export const ACCESS_RETRY_MS = [2_000, 5_000, 15_000];

/** The internal API was down or overloaded through every retry: the host's problem, never the game's. */
export class AccessUnavailableError extends Error {}

type AccessInput = {
  apiPort: string | undefined;
  token: string | undefined;
  game: string;
  build: string;
  gamesOrigin: string;
};

/** Obtain an operator-scoped URL without placing the internal credential in it, retrying with backoff. */
export async function operatorArtifactUrl(
  input: AccessInput,
  sleep = (ms: number) => new Promise((done) => setTimeout(done, ms)),
): Promise<string> {
  if (!input.apiPort || !/^\d+$/u.test(input.apiPort) || !input.token)
    throw new Error('operator artifact access is not configured');
  for (const wait of ACCESS_RETRY_MS) {
    try {
      return await requestAccess(input);
    } catch (error) {
      // A refusal (bad token, missing route, wrong origin) will not heal by waiting: report it now.
      if (!(error instanceof AccessUnavailableError)) throw error;
      await sleep(wait);
    }
  }
  return requestAccess(input);
}

async function requestAccess(input: AccessInput): Promise<string> {
  const response = await fetch(
    `http://127.0.0.1:${input.apiPort}/internal/operator/games/${encodeURIComponent(input.game)}/builds/${encodeURIComponent(input.build)}/access`,
    {
      method: 'POST',
      headers: { 'x-ogm-internal': input.token! },
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    },
  ).catch(() => {
    throw new AccessUnavailableError('operator artifact access is unavailable');
  });
  if (!response.ok) {
    const message = `operator artifact access returned HTTP ${response.status}`;
    throw [408, 429].includes(response.status) || response.status >= 500
      ? new AccessUnavailableError(message)
      : new Error(message);
  }
  const result = (await response.json()) as { url?: unknown };
  if (typeof result.url !== 'string' || new URL(result.url).origin !== new URL(input.gamesOrigin).origin)
    throw new Error('operator artifact access returned an unexpected origin');
  return result.url;
}
