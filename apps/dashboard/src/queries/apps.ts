import { unwrap } from '@repo/api-client/unwrap';
import { queryOptions } from '@tanstack/react-query';
import { api } from '#lib/api.ts';

export const APP_SETTLING_POLL_MS = 2_000;

async function fetchApps() {
  return unwrap(await api.api.apps.get()).apps;
}

async function fetchApp(appId: string) {
  return unwrap(await api.api.apps({ appId }).get());
}

export type AppSummary = Awaited<ReturnType<typeof fetchApp>>;

export const appsQueryOptions = queryOptions({
  queryKey: ['apps'],
  queryFn: fetchApps,
  refetchInterval: (query) =>
    query.state.data?.some((app) => app.state === 'deleting') ? APP_SETTLING_POLL_MS : false,
});

export function appQueryOptions(appId: string) {
  return queryOptions({
    queryKey: ['apps', appId],
    queryFn: () => fetchApp(appId),
  });
}
