import type { CreditsDocument } from '@ogm/contracts/browser';

import { api, ApiError } from '../../lib/api/client';

export async function getCredits(gameId?: string, buildId?: string): Promise<CreditsDocument> {
  if ((gameId === undefined) !== (buildId === undefined)) throw new TypeError('gameId and buildId must be paired');
  const params = new URLSearchParams({ view: 'display' });
  if (gameId !== undefined) {
    params.set('gameId', gameId);
    params.set('buildId', buildId as string);
  }
  const query = `?${params}`;
  try {
    return await api<CreditsDocument>(`/credits${query}`);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 400) throw error;
    params.delete('view');
    const legacyQuery = params.toString();
    return api<CreditsDocument>(`/credits${legacyQuery ? `?${legacyQuery}` : ''}`);
  }
}
