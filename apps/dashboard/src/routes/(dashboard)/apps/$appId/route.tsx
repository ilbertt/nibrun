import { createFileRoute, Outlet } from '@tanstack/react-router';
import { AppActions } from '#components/apps/app-actions.tsx';
import { AppExpiryNotice } from '#components/apps/app-expiry-notice.tsx';
import { AppTabs } from '#components/apps/app-tabs.tsx';
import { AppTitle } from '#components/apps/app-title.tsx';
import { useApp } from '#lib/hooks/use-app.ts';
import { useAppId } from '#lib/hooks/use-app-id.ts';
import { useAppPageAnalytics } from '#lib/hooks/use-app-page-analytics.ts';

export const Route = createFileRoute('/(dashboard)/apps/$appId')({ component: RouteComponent });

function RouteComponent() {
  const appId = useAppId();
  const app = useApp(appId);
  useAppPageAnalytics(appId);
  const expiresAt = app.data?.expiresAt ?? null;

  return (
    <div className="workspace-detail @container/main flex h-full flex-col gap-4 p-4 md:gap-6 md:p-6">
      <div className="flex shrink-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AppTitle />
          <AppActions />
        </div>
        {expiresAt !== null && <AppExpiryNotice expiresAt={expiresAt} />}
        <AppTabs />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}
