import { servingHostname } from '@repo/app-ui';
import { Button } from '@repo/ui/components/button';
import { Skeleton } from '@repo/ui/components/skeleton';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import { AppIcon } from '#components/apps/app-icon.tsx';
import { AppStatusBadge } from '#components/apps/app-status-badge.tsx';
import { AppsTable } from '#components/apps/apps-table.tsx';
import { HostnameLink } from '#components/apps/hostname-link.tsx';
import { NoAppsEmpty } from '#components/apps/no-apps-empty.tsx';
import { Workspace } from '#components/apps/workspace.tsx';
import { FailureEmpty } from '#components/failure-empty.tsx';
import { dayAndMinute } from '#lib/format-timestamp.ts';
import { useApps } from '#lib/hooks/use-apps.ts';
import { Route as AppRoute } from '#routes/(dashboard)/apps/$appId/index.tsx';

export function AppsList() {
  const apps = useApps();
  if (apps.isPending) {
    return <Skeleton className="h-48 w-full rounded-2xl" />;
  }
  if (apps.isError) {
    return <FailureEmpty title="Could not read your apps" reason={apps.error.message} />;
  }
  if (apps.data.length === 0) {
    return (
      <div className="workspace-board canvas-surface workspace-empty">
        <NoAppsEmpty />
      </div>
    );
  }
  return (
    <>
      <Workspace
        items={apps.data.map((app) => ({
          id: app.id,
          name: app.name,
          icon: <AppIcon app={app} />,
          status: <AppStatusBadge app={app} />,
          address: <HostnameLink hostname={servingHostname(app.hostnames)} appId={app.id} />,
          changed: dayAndMinute(app.updatedAt),
          manage: (
            <Button render={<Link to={AppRoute.to} params={{ appId: app.id }} />}>
              Manage app <ArrowUpRight />
            </Button>
          ),
        }))}
      />
      <details className="mt-6">
        <summary className="w-fit cursor-pointer text-muted-foreground text-sm">
          All app details
        </summary>
        <div className="mt-3">
          <AppsTable apps={apps.data} />
        </div>
      </details>
    </>
  );
}
