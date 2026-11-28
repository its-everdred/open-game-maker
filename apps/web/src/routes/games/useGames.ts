import { useQuery } from '@tanstack/react-query';

import { api } from '../../lib/api/client';
import { useSession } from '../../lib/api/session';
import { useCapability } from '../../lib/api/capability';
import { readGames, saveGames } from './gamesCache';
import type { GameSummary } from './types';

type GamesResponse = GameSummary[] | { games: GameSummary[] };

export function useGames() {
  const { data: session } = useSession();
  const userId = session?.user.id;
  const role = useCapability().data?.capability;
  return useQuery({
    queryKey: ['games', userId, role],
    enabled: role !== undefined,
    initialData: () => (role === 'creator' ? readGames(userId) : undefined),
    initialDataUpdatedAt: 0,
    queryFn: async ({ signal }) => {
      const games = unwrapGames(await api<GamesResponse>('/games', { signal }));
      if (!signal.aborted) saveGames(userId, games);
      return games;
    },
  });
}

export function unwrapGames(response: GamesResponse): GameSummary[] {
  return Array.isArray(response) ? response : response.games;
}
