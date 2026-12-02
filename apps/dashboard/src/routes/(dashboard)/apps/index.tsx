import { createFileRoute } from '@tanstack/react-router';
import { AppsList } from '#components/apps/apps-list.tsx';
import { WorkspaceHeading } from '#components/apps/workspace.tsx';
import { DeployDialog } from '#components/deploy/deploy-dialog.tsx';
import { ENABLED } from '#lib/app-actions.ts';

export const Route = createFileRoute('/(dashboard)/apps/')({ component: RouteComponent });

function RouteComponent() {
  return (
    <div className="workspace-page">
      <WorkspaceHeading action={<DeployDialog appId={undefined} availability={ENABLED} />} />
      <AppsList />
    </div>
  );
}
