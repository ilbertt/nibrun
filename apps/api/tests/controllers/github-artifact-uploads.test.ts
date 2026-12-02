import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { Value } from '@sinclair/typebox/value';
import { StatusMap } from 'elysia';
import { BinaryArtifactSchema } from '#lib/api/artifact.ts';
import { ArtifactIdSchema, DeploymentGrantIdSchema } from '#lib/api/identifiers.ts';
import { shortLivedDeploymentTokenConfiguration } from '#lib/auth/deployment-api-keys.ts';
import { UnauthorizedError } from '#lib/errors.ts';
import { toTimestamp } from '#lib/timestamp.ts';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, send, sendJson } from '#tests/controllers/support/api.ts';
import { deploymentToken } from '#tests/support/deployment-tokens.ts';
import {
  GRANT_APP_ID,
  GRANT_OWNER_ID,
  githubDeploymentGrant,
} from '#tests/support/github-deployment-grants.ts';
import { ociImage } from '#tests/support/oci-image.ts';

const { auth, ArtifactsServicePlugin, GitHubDeploymentGrantsServicePlugin } = await import(
  '#services/plugins.ts'
);
const artifacts = ArtifactsServicePlugin.decorator.artifactsService;
const images = ArtifactsServicePlugin.decorator.imageArtifactsService;
const grants = GitHubDeploymentGrantsServicePlugin.decorator.githubDeploymentGrantsService;
const FIXTURE_DIGEST = new Bun.CryptoHasher('sha256').update('binary').digest('hex');
const ARTIFACT_ID = Value.Parse(ArtifactIdSchema, 'artifact-1');
const URL = `${ORIGIN}/api/apps/${GRANT_APP_ID}/artifacts`;
const RESOURCE_URL = `${URL}/${ARTIFACT_ID}`;
const TOKEN = await deploymentToken({});
const TOKEN_EXPIRY = (
  await auth.api.verifyApiKey({
    body: { configId: shortLivedDeploymentTokenConfiguration.configId, key: TOKEN },
  })
).key!.expiresAt!;
const HEADERS = { authorization: `Bearer ${TOKEN}` };
const BODY = { filename: 'server', sizeBytes: 1024 };
const IMAGE_BODY = { image: ociImage() };
const UPLOAD = { artifactId: ARTIFACT_ID, url: 'https://storage.test/upload' };
const ACCOUNT = await registeredAccount();

afterEach(function restoreMocks() {
  mock.restore();
});

test('a GitHub deployment grant creates an upload without an account session', async () => {
  const grant = githubDeploymentGrant();
  const authenticate = spyOn(grants, 'authenticate').mockResolvedValue(grant);
  const create = spyOn(artifacts, 'create').mockResolvedValue(UPLOAD);
  const response = await sendJson({ method: 'POST', url: URL, headers: HEADERS, body: BODY });
  expect(response.status).toBe(StatusMap.Created);
  expect(await response.json()).toEqual(UPLOAD);
  expect(authenticate).toHaveBeenCalledWith({
    appId: GRANT_APP_ID,
    ownerId: GRANT_OWNER_ID,
    grantId: grant.id,
  });
  expect(create).toHaveBeenCalledWith({
    ...BODY,
    appId: GRANT_APP_ID,
    ownerId: GRANT_OWNER_ID,
    isAnonymous: false,
    deploymentGrant: {
      id: grant.id,
      expires_at: new Date(Math.min(grant.expires_at.getTime(), TOKEN_EXPIRY.getTime())),
    },
  });
});

test('a GitHub deployment grant can register an OCI image for its app', async () => {
  const grant = githubDeploymentGrant();
  spyOn(grants, 'authenticate').mockResolvedValue(grant);
  const imageArtifact = {
    ...IMAGE_BODY.image,
    id: ARTIFACT_ID,
    appId: GRANT_APP_ID,
    createdAt: toTimestamp(new Date()),
  };
  const register = spyOn(images, 'create').mockResolvedValue(imageArtifact);
  const response = await sendJson({
    method: 'POST',
    url: URL,
    headers: HEADERS,
    body: IMAGE_BODY,
  });
  expect(response.status).toBe(StatusMap.Created);
  expect(await response.json()).toEqual(imageArtifact);
  expect(register).toHaveBeenCalledWith({
    ...IMAGE_BODY,
    appId: GRANT_APP_ID,
    ownerId: GRANT_OWNER_ID,
    isAnonymous: false,
    deploymentGrant: {
      id: grant.id,
      expires_at: new Date(Math.min(grant.expires_at.getTime(), TOKEN_EXPIRY.getTime())),
    },
  });
});

test('completion and cancellation accept a fresh grant for the same app', async () => {
  const grant = githubDeploymentGrant();
  const create = spyOn(artifacts, 'create').mockResolvedValue(UPLOAD);
  const authenticate = spyOn(grants, 'authenticate').mockResolvedValue(grant);
  const created = await sendJson({ method: 'POST', url: URL, headers: HEADERS, body: BODY });
  expect(created.status).toBe(StatusMap.Created);
  expect(create).toHaveBeenCalled();
  const freshGrant = { ...grant, id: Value.Parse(DeploymentGrantIdSchema, 'grant-2') };
  const freshToken = await deploymentToken({ grantId: freshGrant.id });
  const freshHeaders = { authorization: `Bearer ${freshToken}` };
  authenticate.mockResolvedValue(freshGrant);
  const artifact = Value.Parse(BinaryArtifactSchema, {
    id: ARTIFACT_ID,
    appId: GRANT_APP_ID,
    digest: FIXTURE_DIGEST,
    sizeBytes: 1024,
    objectKey: 'sha256/server',
    originalFileName: 'server',
    createdAt: new Date().toISOString(),
  });
  const complete = spyOn(artifacts, 'completeUpload').mockResolvedValue(artifact);
  const fail = spyOn(artifacts, 'failUpload').mockResolvedValue(undefined);
  const completed = await sendJson({
    method: 'PATCH',
    url: RESOURCE_URL,
    headers: freshHeaders,
    body: { upload: 'complete' },
  });
  expect(completed.status).toBe(StatusMap.OK);
  expect(await completed.json()).toEqual(artifact);
  const canceled = await sendJson({
    method: 'PATCH',
    url: RESOURCE_URL,
    headers: freshHeaders,
    body: { upload: 'failed' },
  });
  expect(canceled.status).toBe(StatusMap['No Content']);
  const expected = {
    appId: GRANT_APP_ID,
    artifactId: ARTIFACT_ID,
    ownerId: GRANT_OWNER_ID,
  };
  expect(complete).toHaveBeenCalledWith(expected);
  expect(fail).toHaveBeenCalledWith(expected);
  expect(authenticate.mock.calls).toEqual([
    [{ appId: GRANT_APP_ID, ownerId: GRANT_OWNER_ID, grantId: grant.id }],
    [{ appId: GRANT_APP_ID, ownerId: GRANT_OWNER_ID, grantId: freshGrant.id }],
    [{ appId: GRANT_APP_ID, ownerId: GRANT_OWNER_ID, grantId: freshGrant.id }],
  ]);
});

test('invalid or app-mismatched grants cannot fall back to a valid account cookie', async () => {
  spyOn(grants, 'authenticate').mockRejectedValue(new UnauthorizedError());
  const create = spyOn(artifacts, 'create');
  const register = spyOn(images, 'create');
  const complete = spyOn(artifacts, 'completeUpload');
  const headers = { ...HEADERS, cookie: ACCOUNT.cookie };
  for (const response of [
    await sendJson({ method: 'POST', url: URL, headers, body: BODY }),
    await sendJson({ method: 'POST', url: URL.replace('app-1', 'app-2'), headers, body: BODY }),
    await sendJson({ method: 'POST', url: URL, headers, body: IMAGE_BODY }),
    await sendJson({
      method: 'POST',
      url: URL.replace('app-1', 'app-2'),
      headers,
      body: IMAGE_BODY,
    }),
    await sendJson({ method: 'PATCH', url: RESOURCE_URL, headers, body: { upload: 'complete' } }),
  ]) {
    expect(response.status).toBe(StatusMap.Unauthorized);
  }
  expect(create).not.toHaveBeenCalled();
  expect(register).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
});

test('grants cannot use an account cookie to authorize artifact reads, app changes, or data imports', async () => {
  const authenticate = spyOn(grants, 'authenticate');
  const headers = { ...HEADERS, cookie: ACCOUNT.cookie };
  for (const response of [
    await send({ url: URL, headers }),
    await send({ url: RESOURCE_URL, headers }),
    await send({ url: `${ORIGIN}/api/apps/${GRANT_APP_ID}`, headers }),
    await sendJson({
      method: 'POST',
      url: `${ORIGIN}/api/apps/${GRANT_APP_ID}/imports`,
      headers,
      body: BODY,
    }),
  ]) {
    expect(response.status).toBe(StatusMap.Unauthorized);
  }
  expect(authenticate).not.toHaveBeenCalled();
});

test('account cookies and Better Auth bearer sessions still create account uploads', async () => {
  const authenticate = spyOn(grants, 'authenticate');
  const create = spyOn(artifacts, 'create').mockResolvedValue(UPLOAD);
  const credentials: Record<string, string>[] = [
    { cookie: ACCOUNT.cookie },
    { authorization: `Bearer ${ACCOUNT.token}` },
    { authorization: `Bearer ${ACCOUNT.signedToken}` },
  ];
  for (const headers of credentials) {
    const response = await sendJson({ method: 'POST', url: URL, headers, body: BODY });
    expect(response.status).toBe(StatusMap.Created);
  }
  expect(create).toHaveBeenLastCalledWith({
    ...BODY,
    appId: GRANT_APP_ID,
    ownerId: ACCOUNT.ownerId,
    isAnonymous: false,
    deploymentGrant: null,
  });
  expect(authenticate).not.toHaveBeenCalled();
});

test('an empty bearer credential preserves the native account cookie session', async () => {
  const authenticate = spyOn(grants, 'authenticate');
  const create = spyOn(artifacts, 'create').mockResolvedValue(UPLOAD);
  const response = await sendJson({
    method: 'POST',
    url: URL,
    body: BODY,
    headers: { authorization: 'Bearer ', cookie: ACCOUNT.cookie },
  });
  expect(response.status).toBe(StatusMap.Created);
  expect(await response.json()).toEqual(UPLOAD);
  expect(create).toHaveBeenCalledWith({
    ...BODY,
    appId: GRANT_APP_ID,
    ownerId: ACCOUNT.ownerId,
    isAnonymous: false,
    deploymentGrant: null,
  });
  expect(authenticate).not.toHaveBeenCalled();
});

test('a grant cannot turn an upload request into a server-side download', async () => {
  spyOn(grants, 'authenticate').mockResolvedValue(githubDeploymentGrant());
  const response = await sendJson({
    method: 'POST',
    url: URL,
    headers: HEADERS,
    body: { url: 'https://releases.test/server' },
  });
  expect(response.status).toBe(StatusMap.Forbidden);
});
