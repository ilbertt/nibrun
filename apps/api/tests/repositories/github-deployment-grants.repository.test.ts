import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { type AppId, HostnameSchema } from '@repo/protocol';
import { Value } from '@sinclair/typebox/value';
import type { SQL } from 'bun';
import { type Queries, schema } from '#db/queries.gen.ts';
import { AppNameSchema, RuntimeSettingsPatchSchema } from '#lib/api/app.ts';
import { DeploymentInitiator } from '#lib/api/deployment-initiator.ts';
import { DnsLabelSchema } from '#lib/api/dns-label.ts';
import { ArtifactIdSchema, OAuthClientIdSchema, OwnerIdSchema } from '#lib/api/identifiers.ts';
import { configWithDefaults } from '#lib/app-config.ts';
import { DEPLOYMENT_GRANT_LIFETIME_MS } from '#lib/deployment-grant-policy.ts';
import { UnauthorizedError } from '#lib/errors.ts';
import type { GitHubActionsOidcClaims } from '#lib/github-actions-oidc.ts';
import { OperationClient } from '#lib/operation-client.ts';
import { AppsRepository } from '#repositories/apps.repository.ts';
import { DeploymentsRepository } from '#repositories/deployments.repository.ts';
import { GitHubDeploymentGrantsRepository } from '#repositories/github-deployment-grants.repository.ts';
import { ImageArtifactsRepository } from '#repositories/image-artifacts.repository.ts';
import { TrustedWorkflowsRepository } from '#repositories/trusted-workflows.repository.ts';
import { GitHubDeploymentGrantsService } from '#services/github-deployment-grants.service.ts';
import { grant as grantCapacity } from '#tests/support/benefits.ts';
import { CLOUDFLARE_ACCESS } from '#tests/support/cloudflare-access.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import {
  GitHubOidcProviderFixture,
  githubClaims,
  type SigningKey,
  signingKey,
  signToken,
} from '#tests/support/github-actions-oidc.ts';
import { githubGrantProvenance } from '#tests/support/github-deployment-grants.ts';
import { ociImage } from '#tests/support/oci-image.ts';
import { trustedWorkflow } from '#tests/support/trusted-workflows.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
const OWNER_ID = Value.Parse(OwnerIdSchema, 'grant-owner');
const OTHER_OWNER_ID = Value.Parse(OwnerIdSchema, 'grant-stranger');
let sql: SQL;
let key: SigningKey;
const APP_QUOTA = 100;

beforeAll(async function initializeDatabase() {
  sql = await startTestDatabase();
  key = await signingKey({ kid: 'database-grants' });
  for (const ownerId of [OWNER_ID, OTHER_OWNER_ID]) {
    await sql.unsafe(
      `INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
       VALUES ($1, $1, $2, true, now(), now())`,
      [ownerId, `${ownerId}@example.test`],
    );
    await grantCapacity({ sql, ownerId, benefits: { extra_apps: APP_QUOTA } });
  }
}, DATABASE_START_TIMEOUT_MS);

afterAll(async function stopDatabase() {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

function grantsRepository() {
  return new GitHubDeploymentGrantsRepository(withTypes<Queries>(sql));
}

function workflowsRepository() {
  return new TrustedWorkflowsRepository(withTypes<Queries>(sql));
}

function service() {
  return new GitHubDeploymentGrantsService({
    identityService: new GitHubOidcProviderFixture([key.jwk]).service(),
    grantsRepo: grantsRepository(),
  });
}

function identity(): GitHubActionsOidcClaims {
  return { ...githubClaims(), jti: Bun.randomUUIDv7() };
}

async function configuredApp(): Promise<AppId> {
  const slug = Value.Parse(DnsLabelSchema, `grant-${Bun.randomUUIDv7()}`);
  const created = await new AppsRepository(withTypes<Queries>(sql)).create({
    client: OperationClient.Cli,
    ownerId: OWNER_ID,
    anonymousAppsAtMost: null,
    name: Value.Parse(AppNameSchema, 'Grant app'),
    slug,
    hostname: Value.Parse(HostnameSchema, `${slug}.apps.test`),
    config: { ...configWithDefaults(), environment: {} },
  });
  if (created.outcome !== 'created') {
    throw new Error('The grant fixture app must be created.');
  }
  const appId = created.app.id;
  await workflowsRepository().create({ appId, ownerId: OWNER_ID, workflow: trustedWorkflow() });
  return appId;
}

async function grant({
  appId,
  claims = identity(),
}: {
  appId: AppId;
  claims?: GitHubActionsOidcClaims;
}) {
  const identityToken = await signToken({ key, claims });
  return service().exchange({ appId, identityToken });
}

test.each(['refs/heads/main', 'refs/tags/v2026.10.4'])(
  'independent API instances share grant references and immutable GitHub provenance from %s',
  async (ref) => {
    const appId = await configuredApp();
    const claims = {
      ...identity(),
      ref,
      sub: `repo:acme/backend:ref:${ref}`,
      workflow_ref: `acme/backend/.github/workflows/deploy.yml@${ref}`,
      run_attempt: '2',
      environment: 'production',
      job_workflow_ref: 'acme/workflows/.github/workflows/deploy.yml@refs/heads/main',
      job_workflow_sha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    };
    const issued = await grant({ appId, claims });
    const authorized = await service().authenticate({
      appId,
      grantId: issued.id,
      ownerId: OWNER_ID,
    });
    expect(authorized).toMatchObject(githubGrantProvenance(claims));
    expect(authorized.owner_id).toBe(OWNER_ID);
    expect(authorized.app_id).toBe(appId);
    const rows = await sql.unsafe(
      'SELECT id, github_token_jti FROM nibrun.github_deployment_grants WHERE app_id = $1 AND owner_id = $2',
      [appId, OWNER_ID],
    );
    expect(rows).toEqual([{ id: issued.id, github_token_jti: claims.jti }]);
    const otherApp = await configuredApp();
    await expect(
      service().authenticate({ appId: otherApp, grantId: issued.id, ownerId: OWNER_ID }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(
      service().authenticate({ appId, grantId: issued.id, ownerId: OTHER_OWNER_ID }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  },
);

test('concurrent exchanges consume the same GitHub token once per app', async () => {
  const appId = await configuredApp();
  const identityToken = await signToken({ key, claims: identity() });
  const outcomes = await Promise.allSettled([
    service().exchange({ appId, identityToken }),
    service().exchange({ appId, identityToken }),
  ]);
  expect(
    outcomes.filter(function succeeded(outcome) {
      return outcome.status === 'fulfilled';
    }),
  ).toHaveLength(1);
  const rejected = outcomes.find(function failed(outcome) {
    return outcome.status === 'rejected';
  });
  expect(rejected?.status === 'rejected' ? rejected.reason : null).toBeInstanceOf(
    UnauthorizedError,
  );
  const rows = await sql.unsafe(
    'SELECT id FROM nibrun.github_deployment_grants WHERE app_id = $1 AND owner_id = $2',
    [appId, OWNER_ID],
  );
  expect(rows).toHaveLength(1);
});

test('even an unchanged workflow update rotates authorization and revokes existing grants', async () => {
  const appId = await configuredApp();
  const issued = await grant({ appId });
  const trust = await grantsRepository().findTrust({ appId, repository: 'acme/backend' });
  if (!trust) {
    throw new Error('Missing fixture trust');
  }
  await workflowsRepository().update({
    appId,
    ownerId: OWNER_ID,
    workflowId: trust.id,
    workflow: trustedWorkflow(),
  });
  const updated = await grantsRepository().findTrust({ appId, repository: 'acme/backend' });
  expect(updated?.current_revision).not.toBe(trust.current_revision);
  await expect(
    service().authenticate({ appId, grantId: issued.id, ownerId: OWNER_ID }),
  ).rejects.toBeInstanceOf(UnauthorizedError);
});

test('revocation and recreation preserve replay protection without reviving an old grant', async () => {
  const appId = await configuredApp();
  const identityToken = await signToken({ key, claims: identity() });
  const issued = await service().exchange({ appId, identityToken });
  const authorized = await service().authenticate({ appId, grantId: issued.id, ownerId: OWNER_ID });
  await workflowsRepository().remove({
    appId,
    ownerId: OWNER_ID,
    workflowId: authorized.workflow_id,
  });
  const retainedGrants = await sql.unsafe(
    'SELECT workflow_id, github_token_jti FROM nibrun.github_deployment_grants WHERE id = $1 AND owner_id = $2',
    [issued.id, OWNER_ID],
  );
  expect(retainedGrants).toEqual([
    { workflow_id: authorized.workflow_id, github_token_jti: authorized.github_token_jti },
  ]);
  await expect(
    service().authenticate({ appId, grantId: issued.id, ownerId: OWNER_ID }),
  ).rejects.toBeInstanceOf(UnauthorizedError);
  expect(await grantsRepository().findTrust({ appId, repository: 'acme/backend' })).toBeNull();
  await expect(service().exchange({ appId, identityToken })).rejects.toBeInstanceOf(
    UnauthorizedError,
  );
  await workflowsRepository().create({ appId, ownerId: OWNER_ID, workflow: trustedWorkflow() });
  await expect(
    service().authenticate({ appId, grantId: issued.id, ownerId: OWNER_ID }),
  ).rejects.toBeInstanceOf(UnauthorizedError);
  await expect(service().exchange({ appId, identityToken })).rejects.toBeInstanceOf(
    UnauthorizedError,
  );
  const replacement = await grant({ appId });
  expect(
    (await service().authenticate({ appId, grantId: replacement.id, ownerId: OWNER_ID })).id,
  ).toBe(replacement.id);
});

test('expired grants cannot authenticate or free their consumed GitHub identity for replay', async () => {
  const appId = await configuredApp();
  const identityToken = await signToken({ key, claims: identity() });
  const issued = await service().exchange({ appId, identityToken });
  await sql.unsafe(
    "UPDATE nibrun.github_deployment_grants SET expires_at = now() - interval '1 second' WHERE id = $1 AND owner_id = $2",
    [issued.id, OWNER_ID],
  );
  await expect(
    service().authenticate({ appId, grantId: issued.id, ownerId: OWNER_ID }),
  ).rejects.toBeInstanceOf(UnauthorizedError);
  await expect(service().exchange({ appId, identityToken })).rejects.toBeInstanceOf(
    UnauthorizedError,
  );
});

test('a rule changed after verification and an identity expired before insertion cannot issue grants', async () => {
  const appId = await configuredApp();
  const repository = grantsRepository();
  const trust = await repository.findTrust({ appId, repository: 'acme/backend' });
  if (!trust) {
    throw new Error('Missing fixture trust');
  }
  const input = {
    appId,
    ownerId: OWNER_ID,
    trust,
    identity: identity(),
    expiresAt: new Date(Date.now() + DEPLOYMENT_GRANT_LIFETIME_MS),
  };
  expect(await repository.create({ ...input, ownerId: OTHER_OWNER_ID })).toBeNull();
  expect(await repository.create({ ...input, identity: { ...input.identity, exp: 1 } })).toBeNull();
  await workflowsRepository().update({
    appId,
    ownerId: OWNER_ID,
    workflowId: trust.id,
    workflow: trustedWorkflow({ workflow: 'release.yml' }),
  });
  expect(await repository.create(input)).toBeNull();
});

test('ownership transfer and app deletion invalidate existing deployment capabilities', async () => {
  const appId = await configuredApp();
  const issued = await grant({ appId });
  await sql.unsafe('UPDATE nibrun.apps SET owner_id = $1 WHERE id = $2 AND owner_id = $3', [
    OTHER_OWNER_ID,
    appId,
    OWNER_ID,
  ]);
  await expect(
    service().authenticate({ appId, grantId: issued.id, ownerId: OWNER_ID }),
  ).rejects.toBeInstanceOf(UnauthorizedError);
  const deletedApp = await configuredApp();
  const deletedGrant = await grant({ appId: deletedApp });
  await sql.unsafe("UPDATE nibrun.apps SET state = 'deleted' WHERE id = $1 AND owner_id = $2", [
    deletedApp,
    OWNER_ID,
  ]);
  await expect(
    service().authenticate({ appId: deletedApp, grantId: deletedGrant.id, ownerId: OWNER_ID }),
  ).rejects.toBeInstanceOf(UnauthorizedError);
  await expect(grant({ appId: deletedApp })).rejects.toBeInstanceOf(UnauthorizedError);
});

test('the workflow foreign key rejects references to a nonexistent trust rule', async () => {
  const appId = await configuredApp();
  const issued = await grant({ appId });
  async function referenceMissingWorkflow() {
    await sql.unsafe(
      'UPDATE nibrun.github_deployment_grants SET workflow_id = $1 WHERE id = $2 AND owner_id = $3',
      [Bun.randomUUIDv7(), issued.id, OWNER_ID],
    );
  }
  await expect(referenceMissingWorkflow()).rejects.toMatchObject({
    errno: '23503',
    constraint:
      schema.github_deployment_grants._constraints.github_deployment_grants_workflow_id_fkey
        ._constraintName,
  });
  expect((await service().authenticate({ appId, grantId: issued.id, ownerId: OWNER_ID })).id).toBe(
    issued.id,
  );
});

async function deploymentInput(appId: AppId) {
  const [artifact] = await sql.unsafe(
    `INSERT INTO nibrun.artifacts (app_id, digest, size_bytes, object_key, original_file_name)
     VALUES ($1, $2, 1, 'binary', 'server') RETURNING id`,
    [appId, new Bun.CryptoHasher('sha256').update('binary').digest('hex')],
  );
  return {
    client: OperationClient.Cli,
    appId,
    ownerId: OWNER_ID,
    artifactId: Value.Parse(ArtifactIdSchema, artifact.id),
    initialDataFrom: null,
    onlyOne: false,
  };
}

test.each(['binary', 'oci'])('%s provenance survives revocation and expiry', async (kind) => {
  const appId = await configuredApp();
  const issued = await grant({ appId });
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  const inserted =
    kind === 'oci'
      ? await new ImageArtifactsRepository(withTypes<Queries>(sql)).insert({
          appId,
          ownerId: OWNER_ID,
          image: ociImage(),
          onlyOne: false,
        })
      : { outcome: 'created' as const, row: { id: (await deploymentInput(appId)).artifactId } };
  if (inserted.outcome !== 'created') {
    throw new Error('The deployment artifact must exist.');
  }
  const input = {
    client: OperationClient.Cli,
    appId,
    ownerId: OWNER_ID,
    artifactId: inserted.row.id,
    deploymentGrantId: issued.id,
  };
  const deployed = await repository.insertWithDeploymentGrant(input);
  if (deployed.outcome !== 'created') {
    throw new Error('The GitHub deployment must be created.');
  }
  expect(deployed.row.initiated_by).toBe(DeploymentInitiator.Owner);
  const authorized = await service().authenticate({
    appId,
    ownerId: OWNER_ID,
    grantId: issued.id,
  });
  await workflowsRepository().remove({
    appId,
    ownerId: OWNER_ID,
    workflowId: authorized.workflow_id,
  });
  expect(await repository.insertWithDeploymentGrant(input)).toEqual({ outcome: 'no-grant' });
  await sql.unsafe(
    "UPDATE nibrun.github_deployment_grants SET expires_at = now() - interval '1 second' WHERE id = $1 AND owner_id = $2",
    [issued.id, OWNER_ID],
  );
  expect(
    await repository.findById({ appId, ownerId: OWNER_ID, deploymentId: deployed.row.id }),
  ).toMatchObject({
    github_repository: authorized.github_repository,
    github_workflow_ref: authorized.github_workflow_ref,
    github_ref: authorized.github_ref,
    github_commit_sha: authorized.github_commit_sha,
    github_run_id: authorized.github_run_id,
    github_run_attempt: authorized.github_run_attempt,
  });
  expect((await repository.listByApp({ appId, ownerId: OWNER_ID }))[0]?.github_run_id).toBe(
    authorized.github_run_id,
  );
});

test('manual redeploys and rollbacks do not inherit a GitHub artifact origin', async () => {
  const appId = await configuredApp();
  const issued = await grant({ appId });
  const input = await deploymentInput(appId);
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  const github = await repository.insertWithDeploymentGrant({
    ...input,
    deploymentGrantId: issued.id,
  });
  if (github.outcome !== 'created') {
    throw new Error('The GitHub deployment must be created.');
  }
  const manual = await repository.insert(input);
  expect(manual.outcome === 'created' ? manual.row.github_repository : undefined).toBeNull();
  const rollback = await repository.insertRollback({
    client: OperationClient.Cli,
    appId,
    ownerId: OWNER_ID,
    rollbackOf: github.row.id,
  });
  expect(rollback?.github_repository).toBeNull();
  expect(rollback?.artifact_id).toBe(github.row.artifact_id);
});

test('another app grant cannot attach provenance or supersede the existing deployment', async () => {
  const appId = await configuredApp();
  const foreignGrant = await grant({ appId: await configuredApp() });
  const input = await deploymentInput(appId);
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  const current = await repository.insert(input);
  if (current.outcome !== 'created') {
    throw new Error('The current deployment must be created.');
  }
  expect(
    await repository.insertWithDeploymentGrant({
      ...input,
      deploymentGrantId: foreignGrant.id,
    }),
  ).toEqual({ outcome: 'no-grant' });
  expect(
    await repository.insertWithDeploymentGrant({
      ...input,
      ownerId: OTHER_OWNER_ID,
      deploymentGrantId: foreignGrant.id,
    }),
  ).toEqual({ outcome: 'no-artifact' });
  expect(
    await repository.findById({ appId, ownerId: OWNER_ID, deploymentId: current.row.id }),
  ).toMatchObject({ state: 'pending', github_repository: null });
});

test.each([
  { clientId: null, chatId: null, constraint: null },
  { clientId: 'registered-client', chatId: null, constraint: null },
  { clientId: 'registered-client', chatId: 'originating-chat', constraint: null },
  {
    clientId: null,
    chatId: 'originating-chat',
    constraint:
      schema.deployments._constraints.deployments_mcp_chat_requires_client._constraintName,
  },
  {
    clientId: 'registered-client',
    chatId: '',
    constraint: schema.deployments._constraints.deployments_mcp_chat_nonempty._constraintName,
  },
])('MCP chat constraints enforce their named rules: %j', async (input) => {
  const appId = await configuredApp();
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  const deployed = await repository.insert(await deploymentInput(appId));
  if (deployed.outcome !== 'created') {
    throw new Error('The deployment must be created.');
  }
  const deploymentId = deployed.row.id;
  async function setProvenance() {
    await sql.unsafe(
      `UPDATE nibrun.deployments SET mcp_client_id = $1, mcp_chat_id = $2
       WHERE id = $3 AND app_id IN (SELECT id FROM nibrun.apps WHERE owner_id = $4)`,
      [input.clientId, input.chatId, deploymentId, OWNER_ID],
    );
  }
  if (input.constraint !== null) {
    await expect(setProvenance()).rejects.toMatchObject({
      errno: '23514',
      constraint: input.constraint,
    });
    return;
  }
  await setProvenance();
  expect(await repository.findById({ appId, ownerId: OWNER_ID, deploymentId })).toMatchObject({
    mcp_client_id: input.clientId,
    mcp_chat_id: input.chatId,
  });
});

test('settings redeploys pin the latest binary and merge concurrent partial edits', async () => {
  const appId = await configuredApp();
  const repo = new DeploymentsRepository(withTypes<Queries>(sql));
  const settings = {
    appId,
    ownerId: OWNER_ID,
    clientId: Value.Parse(OAuthClientIdSchema, 'settings-client'),
    chatId: 'settings-chat',
  };
  const port = Value.Parse(RuntimeSettingsPatchSchema, { httpPort: 8080 });
  expect(await repo.insertWithMcpClient({ ...settings, config: port })).toEqual({
    outcome: 'no-artifact',
  });

  const binary = await deploymentInput(appId);
  expect((await repo.insert(binary)).outcome).toBe('created');
  expect(
    await repo.insertWithMcpClient({ ...settings, ownerId: OTHER_OWNER_ID, config: port }),
  ).toEqual({ outcome: 'no-artifact' });
  await expect(
    repo.insertWithMcpClient({ ...settings, config: { access: CLOUDFLARE_ACCESS } }),
  ).rejects.toThrow();
  const [original] = await repo.listByApp(settings);
  expect(original).toMatchObject({ state: 'pending', http_port: configWithDefaults().httpPort });

  const access = {
    ...CLOUDFLARE_ACCESS,
    token: { header: 'Authorization', format: 'bearer' as const },
  };
  const edits = await Promise.all([
    repo.insertWithMcpClient({ ...settings, config: { access, args: ['serve'] } }),
    repo.insertWithMcpClient({ ...settings, config: port }),
  ]);
  expect(edits.map((edit) => edit.outcome)).toEqual(['created', 'created']);
  const cleared = await repo.insertWithMcpClient({ ...settings, config: { args: [] } });
  expect(cleared).toMatchObject({
    outcome: 'created',
    row: {
      artifact_id: binary.artifactId,
      args: [],
      http_port: 8080,
      access_kind: 'jwt',
      mcp_client_id: settings.clientId,
      mcp_chat_id: settings.chatId,
    },
  });
  const history = await repo.listByApp(settings);
  expect(history.map((release) => release.state)).toEqual([
    'pending',
    'superseded',
    'superseded',
    'superseded',
  ]);
  expect(history[1]).toMatchObject({ args: ['serve'], http_port: 8080, access_kind: 'jwt' });
  const operations = await sql.unsafe<{ action: string }[]>(
    'SELECT action FROM nibrun.operations WHERE app_id = $1 AND client = $2 ORDER BY id',
    [appId, OperationClient.Mcp],
  );
  expect(operations.map(({ action }) => action)).toEqual(
    history.slice(1).flatMap(() => ['app.updated', 'deployment.requested']),
  );
});

test.each(['registered-client', 'https://claude.ai/oauth/mcp-oauth-client-metadata'])(
  'MCP provenance persists per deployment and is not inherited on reuse: %s',
  async (identity) => {
    const appId = await configuredApp();
    const input = await deploymentInput(appId);
    const repository = new DeploymentsRepository(withTypes<Queries>(sql));
    const clientId = Value.Parse(OAuthClientIdSchema, identity);
    const deployed = await repository.insertWithMcpClient({
      ...input,
      clientId,
      chatId: 'originating-chat',
    });
    if (deployed.outcome !== 'created') {
      throw new Error('The MCP deployment must be created.');
    }
    expect(deployed.row.initiated_by).toBe(DeploymentInitiator.Owner);
    const owned = { appId, ownerId: OWNER_ID, deploymentId: deployed.row.id };
    expect(deployed.row.mcp_client_id).toBe(clientId);
    expect([
      ...(await sql.unsafe(
        'SELECT action, client FROM nibrun.operations WHERE deployment_id = $1',
        [deployed.row.id],
      )),
    ]).toEqual([{ action: 'deployment.requested', client: 'mcp' }]);
    expect(deployed.row.mcp_chat_id).toBe('originating-chat');
    expect(deployed.row.github_repository).toBeNull();
    expect((await repository.findById(owned))?.mcp_client_id).toBe(clientId);
    expect((await repository.findById(owned))?.mcp_chat_id).toBe('originating-chat');
    expect((await repository.listByApp({ appId, ownerId: OWNER_ID }))[0]?.mcp_client_id).toBe(
      clientId,
    );
    expect((await repository.listByApp({ appId, ownerId: OWNER_ID }))[0]?.mcp_chat_id).toBe(
      'originating-chat',
    );
    expect(await repository.findById({ ...owned, ownerId: OTHER_OWNER_ID })).toBeNull();
    expect(
      await repository.insertWithMcpClient({
        ...input,
        clientId,
        chatId: 'originating-chat',
        ownerId: OTHER_OWNER_ID,
      }),
    ).toEqual({ outcome: 'no-artifact' });
    expect((await repository.findById(owned))?.state).toBe('pending');
    const manual = await repository.insert(input);
    expect(manual.outcome === 'created' ? manual.row.mcp_client_id : undefined).toBeNull();
    expect(manual.outcome === 'created' ? manual.row.mcp_chat_id : undefined).toBeNull();
    const rollback = await repository.insertRollback({
      client: OperationClient.Cli,
      appId,
      ownerId: OWNER_ID,
      rollbackOf: deployed.row.id,
    });
    expect(rollback?.mcp_client_id).toBeNull();
    expect(rollback?.mcp_chat_id).toBeNull();
    expect(rollback?.artifact_id).toBe(deployed.row.artifact_id);
    expect((await repository.findById(owned))?.mcp_client_id).toBe(clientId);
    expect((await repository.findById(owned))?.mcp_chat_id).toBe('originating-chat');
  },
);
