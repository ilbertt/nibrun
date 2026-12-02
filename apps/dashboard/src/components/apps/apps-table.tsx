import { servingHostname } from '@repo/app-ui';
import { Link } from '@tanstack/react-router';
import { AppIcon } from '#components/apps/app-icon.tsx';
import { AppStatusBadge } from '#components/apps/app-status-badge.tsx';
import { HostnameLink } from '#components/apps/hostname-link.tsx';
import { Workspace } from '#components/apps/workspace.tsx';
import { dayAndMinute } from '#lib/format-timestamp.ts';
import type { AppSummary } from '#queries/apps.ts';
import { Route as AppRoute } from '#routes/(dashboard)/apps/$appId/index.tsx';

export function AppsTable({ apps }: { apps: readonly AppSummary[] }) {
  return (
    <Workspace
      items={apps.map((app) => ({
        id: app.id,
        icon: <AppIcon app={app} />,
        name: (
          <Link to={AppRoute.to} params={{ appId: app.id }}>
            {app.name}
          </Link>
        ),
        status: <AppStatusBadge app={app} />,
        address: <HostnameLink hostname={servingHostname(app.hostnames)} appId={app.id} />,
        changed: dayAndMinute(app.updatedAt),
      }))}
    />
  );
}
