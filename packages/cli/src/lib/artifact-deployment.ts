import type { RegistryImage } from '@repo/app-operations';
import { createCliApiClient } from '#lib/api.ts';
import type { DeploymentCredentialsContract } from '#lib/deployment-credentials.ts';
import { DeploymentError, deploymentApiRequest } from '#lib/deployment-error.ts';

type DeploymentTarget = {
  apiUrl: string;
  appId: string;
  credentials: DeploymentCredentialsContract;
};

type DeployBinaryInput = DeploymentTarget & {
  filename: string;
  binary: Blob;
  maskSecret: (secret: string) => void;
};

async function client(input: DeploymentTarget) {
  return createCliApiClient({
    baseUrl: input.apiUrl,
    headers: { authorization: `Bearer ${await input.credentials.accessToken()}` },
  });
}

export async function deployBinary(input: DeployBinaryInput): Promise<string> {
  const api = await client(input);
  const created = await deploymentApiRequest({
    response: api.api.apps({ appId: input.appId }).artifacts.post({
      filename: input.filename,
      sizeBytes: input.binary.size,
    }),
    operation: 'request a binary upload',
    rejectionHint: undefined,
  });
  if (!('url' in created)) {
    throw new DeploymentError('The API did not provide a binary upload URL.');
  }
  input.maskSecret(created.url);
  try {
    const response = await fetch(created.url, {
      method: 'PUT',
      body: input.binary,
      headers: { 'content-length': String(input.binary.size) },
      redirect: 'error',
    });
    if (!response.ok) {
      throw new DeploymentError(
        `Binary upload failed (HTTP ${response.status}). No deployment was created. Retry the workflow.`,
      );
    }
  } catch (error) {
    await cancelUpload({ input, artifactId: created.artifactId });
    if (error instanceof DeploymentError) {
      throw error;
    }
    throw new DeploymentError(
      'Binary upload failed: storage could not be reached. No deployment was created. Check network connectivity, then retry.',
    );
  }
  const completionApi = await client(input);
  const completed = await deploymentApiRequest({
    response: completionApi.api
      .apps({ appId: input.appId })
      .artifacts({ artifactId: created.artifactId })
      .patch({ upload: 'complete' }),
    operation: 'confirm the binary upload',
    rejectionHint: undefined,
  });
  if (!completed) {
    throw new DeploymentError('The API did not confirm the completed upload.');
  }
  return createDeployment({ target: input, artifactId: completed.id });
}

export async function deployImage(
  input: DeploymentTarget & { image: RegistryImage },
): Promise<string> {
  const api = await client(input);
  const artifact = await deploymentApiRequest({
    response: api.api.apps({ appId: input.appId }).artifacts.post({ image: input.image }),
    operation: 'register the OCI image',
    rejectionHint: undefined,
  });
  if (!('kind' in artifact) || artifact.kind !== 'oci') {
    throw new DeploymentError('The API did not return a registered image artifact.');
  }
  return createDeployment({ target: input, artifactId: artifact.id });
}

async function createDeployment({
  target,
  artifactId,
}: {
  target: DeploymentTarget;
  artifactId: string;
}): Promise<string> {
  const deploymentApi = await client(target);
  const deployment = await deploymentApiRequest({
    response: deploymentApi.api.apps({ appId: target.appId }).deployments.post({ artifactId }),
    operation: 'create the deployment',
    rejectionHint: undefined,
  });
  return deployment.id;
}

async function cancelUpload({
  input,
  artifactId,
}: {
  input: DeploymentTarget;
  artifactId: string;
}): Promise<void> {
  try {
    const api = await client(input);
    await api.api
      .apps({ appId: input.appId })
      .artifacts({ artifactId })
      .patch({ upload: 'failed' });
  } catch {
    return;
  }
}
