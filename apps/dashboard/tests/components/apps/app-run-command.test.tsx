import { expect, test } from 'bun:test';
import type { Artifact, BinaryArtifact, ImageArtifact } from '@repo/api-client/models';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AppSummary } from '#queries/apps.ts';
import type { DeploymentSummary } from '#queries/deployments.ts';
import { setupBrowserLocation } from '#tests/support/browser.ts';
import { IMAGE_DIGEST } from '#tests/support/image-source.ts';

setupBrowserLocation();
const { AppRunCommand } = await import('#components/apps/app-run-command.tsx');
const { artifactQueryOptions } = await import('#queries/artifacts.ts');
const { newestDeploymentQueryOptions } = await import('#queries/deployments.ts');

const APP_ID = 'app-1';
const ARTIFACT = {
  id: 'artifact-1',
  appId: APP_ID,
  digest: IMAGE_DIGEST,
  createdAt: '2026-10-08T09:00:00.000Z',
};

function commandMarkup({ artifact, args }: { artifact: Artifact; args: string[] }): string {
  const queryClient = new QueryClient();
  queryClient.setQueryData(newestDeploymentQueryOptions(APP_ID).queryKey, {
    artifactId: artifact.id,
    config: { args },
  } as DeploymentSummary);
  queryClient.setQueryData(
    artifactQueryOptions({ appId: APP_ID, artifactId: artifact.id }).queryKey,
    artifact,
  );
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <AppRunCommand app={{ id: APP_ID, config: { args: ['draft-argument'] } } as AppSummary} />
    </QueryClientProvider>,
  );
}

test('the configuration shows the deployed OCI program and image in separate fields', () => {
  const image: ImageArtifact = {
    ...ARTIFACT,
    kind: 'oci',
    repository: 'docker.io/louislam/uptime-kuma',
    program: '/usr/local/bin/node',
    workingDirectory: '/app',
  };
  const markup = commandMarkup({ artifact: image, args: ['server/server.js'] });
  expect(markup).toContain('Run command');
  expect(markup).toContain('>/usr/local/bin/node server/server.js</code>');
  expect(markup).toContain('Working directory');
  expect(markup).toContain('>/app</code>');
  expect(markup).toContain('OCI image');
  expect(markup).toContain(`>${image.repository}@sha256:${image.digest}</code>`);
  expect(markup).not.toContain('draft-argument');
});

test('a binary shows its guest command and working directory', () => {
  const binary: BinaryArtifact = {
    ...ARTIFACT,
    objectKey: 'binary',
    originalFileName: 'server',
    sizeBytes: 1024,
  };
  const markup = commandMarkup({ artifact: binary, args: ['serve'] });
  expect(markup).toContain('>/mnt/artifact/server serve</code>');
  expect(markup).toContain('>/app</code>');
  expect(markup).not.toContain('OCI image');
});
