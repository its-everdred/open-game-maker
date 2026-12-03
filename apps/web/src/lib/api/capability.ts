import { useQuery } from '@tanstack/react-query';

import { api } from './client';
import { useSession } from './session';

export function useCapability() {
  const { data: session } = useSession();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ['account-capability', userId],
    queryFn: ({ signal }) =>
      api<{ capability: 'creator' | 'player'; requireGameGrants: boolean; name: string; nameSetupRequired: boolean }>(
        '/me',
        { signal },
      ),
    enabled: Boolean(userId),
    staleTime: 1_000,
    refetchOnWindowFocus: false,
  });
}

export function useCreatorCapability(): boolean {
  return useCapability().data?.capability === 'creator';
}
