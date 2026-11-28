import { useQuery } from '@tanstack/react-query';

import { api } from './client';
import { useSession } from './session';

export function useCapability() {
  const { data: session } = useSession();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ['account-capability', userId],
    queryFn: ({ signal }) => api<{ capability: 'creator' | 'player'; requireGameGrants: boolean }>('/me', { signal }),
    enabled: Boolean(userId),
    staleTime: 1_000,
    refetchOnWindowFocus: false,
  });
}

export function useCreatorCapability(): boolean {
  const account = useCapability();
  return !account.isFetching && !account.isError && account.data?.capability === 'creator';
}
