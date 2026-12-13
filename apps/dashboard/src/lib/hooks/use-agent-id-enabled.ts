import { unwrap } from '@repo/api-client/unwrap';
import { useQuery } from '@tanstack/react-query';
import { api } from '#lib/api.ts';

export function useAgentIdEnabled(): boolean {
  const { data } = useQuery({
    queryKey: ['sign-in-providers'],
    async queryFn() {
      return unwrap(await api.api.auth['sign-in-providers'].get());
    },
  });
  return data?.agentIdEnabled === true;
}
