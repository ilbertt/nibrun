import { Skeleton } from '@repo/ui/components/skeleton';
import { CopyableLine } from '@repo/ui/custom/copyable-line';
import { useDeployedArtifact } from '#lib/hooks/use-deployed-artifact.ts';
import { deployedRun } from '#lib/run-command.ts';
import type { AppSummary } from '#queries/apps.ts';

/**
 * How the app starts, as one line to copy. Without a deployed artifact there is no program to name,
 * so the arguments stand on their own — which is all an app that has never been deployed has.
 */
export function AppRunCommand({ app }: { app: AppSummary }) {
  const deployed = useDeployedArtifact(app.id);

  if (deployed.status === 'unknown') {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-muted-foreground">Arguments</span>
        <AppArguments args={app.config.args} />
      </div>
    );
  }

  const launch =
    deployed.status === 'ready'
      ? deployedRun({ artifact: deployed.artifact, args: deployed.args })
      : undefined;

  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="text-muted-foreground">Run command</span>
        {launch === undefined ? (
          <Skeleton className="h-8 w-full rounded-lg" />
        ) : (
          <CopyableLine value={launch.command} prompt={false} />
        )}
      </div>
      {launch !== undefined && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">Working directory</span>
          <code className="wrap-anywhere">{launch.workingDirectory}</code>
        </div>
      )}
      {deployed.status === 'ready' && 'kind' in deployed.artifact && (
        <div className="flex flex-col gap-2">
          <span className="text-muted-foreground">OCI image</span>
          <CopyableLine
            value={`${deployed.artifact.repository}@sha256:${deployed.artifact.digest}`}
            prompt={false}
          />
        </div>
      )}
    </>
  );
}

function AppArguments({ args }: { args: readonly string[] }) {
  if (args.length === 0) {
    return <span className="text-muted-foreground">The app starts without arguments.</span>;
  }

  return (
    <ol className="flex flex-wrap gap-1">
      {[...args.entries()].map(([position, arg]) => (
        <li key={position} className="rounded-md bg-muted px-2 py-0.5 font-mono">
          {arg}
        </li>
      ))}
    </ol>
  );
}
