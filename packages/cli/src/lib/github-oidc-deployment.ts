import type { InferOptions } from '@parshjs/core';
import type { RegistryImage } from '@repo/app-operations';
import { z } from 'zod';
import type { command } from '#commands/run/[command].ts';
import { DEPLOYMENT_APP_ID_FLAG, GITHUB_TRUSTED_OIDC_FLAG, SHARED_OPTIONS } from '#config.ts';
import { deployBinary, deployImage } from '#lib/artifact-deployment.ts';
import { binaryFrom } from '#lib/deploy.ts';
import { DeploymentCredentials } from '#lib/deployment-credentials.ts';
import { DeploymentError } from '#lib/deployment-error.ts';
import { UsageError } from '#lib/errors.ts';
import {
  maskGitHubSecret,
  readGitHubOidcRequest,
  requestGitHubIdentityToken,
} from '#lib/github-oidc.ts';
import { defineOutput } from '#lib/output.ts';

const SUPPORTED_OPTIONS = new Set<string>([
  GITHUB_TRUSTED_OIDC_FLAG,
  DEPLOYMENT_APP_ID_FLAG,
  SHARED_OPTIONS.detach.name,
  'image',
  'program',
  'working-directory',
]);

const GitHubOidcDeploymentSchema = z.object({
  appId: z.string(),
  deploymentId: z.string(),
});

export const GITHUB_OIDC_DEPLOYMENT_OUTPUT = defineOutput({
  schema: GitHubOidcDeploymentSchema,
  render: ({ value, out }) => out.success(`Deployment ${value.deploymentId} requested.`),
});

type GitHubOidcDeploymentInput = {
  source: string | RegistryImage;
  args: readonly string[];
  options: InferOptions<typeof command.options>;
  apiUrl: string;
};

export async function deployWithGitHubOidc({
  source,
  args,
  options,
  apiUrl,
}: GitHubOidcDeploymentInput): Promise<z.infer<typeof GitHubOidcDeploymentSchema>> {
  const appId = deploymentAppId(options);
  if (args.length > 0) {
    throw new UsageError(`--${GITHUB_TRUSTED_OIDC_FLAG} deploys using the app startup arguments.`);
  }
  const githubOidc = readGitHubOidcRequest();
  const artifact = typeof source === 'string' ? await localBinary(source) : source;
  const credentials = new DeploymentCredentials({
    apiUrl,
    appId,
    getIdentityToken: function identityToken(audience) {
      return requestGitHubIdentityToken({ ...githubOidc, audience });
    },
    maskSecret: maskGitHubSecret,
  });
  try {
    const target = { apiUrl, appId, credentials };
    const deploymentId =
      'kind' in artifact
        ? await deployImage({ ...target, image: artifact })
        : await deployBinary({
            ...target,
            filename: artifact.name,
            binary: artifact.body,
            maskSecret: maskGitHubSecret,
          });
    return { appId, deploymentId };
  } catch (error) {
    if (error instanceof DeploymentError) {
      throw error;
    }
    throw new DeploymentError(
      'GitHub trusted deployment failed unexpectedly. Retry the workflow; if it persists, contact nibrun support.',
    );
  }
}

async function localBinary(source: string) {
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(source)) {
    throw new UsageError(`--${GITHUB_TRUSTED_OIDC_FLAG} requires a compiled file on this machine.`);
  }
  const binary = await binaryFrom({ source });
  if ('url' in binary) {
    throw new UsageError(`--${GITHUB_TRUSTED_OIDC_FLAG} requires a compiled file on this machine.`);
  }
  return binary;
}

function deploymentAppId(options: GitHubOidcDeploymentInput['options']): string {
  if (!options[DEPLOYMENT_APP_ID_FLAG]) {
    throw new UsageError(
      `--${GITHUB_TRUSTED_OIDC_FLAG} requires --${DEPLOYMENT_APP_ID_FLAG} for an existing app.`,
    );
  }
  if (options.detach === false) {
    throw new UsageError(
      `--${GITHUB_TRUSTED_OIDC_FLAG} returns after deployment creation; --${SHARED_OPTIONS.detach.name}=false is not supported.`,
    );
  }
  for (const [name, value] of Object.entries(options)) {
    if (value !== undefined && !SUPPORTED_OPTIONS.has(name)) {
      throw new UsageError(`--${name} is not supported with --${GITHUB_TRUSTED_OIDC_FLAG}.`);
    }
  }
  return options[DEPLOYMENT_APP_ID_FLAG];
}
