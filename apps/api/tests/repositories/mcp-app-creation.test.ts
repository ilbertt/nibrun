import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { Value } from '@sinclair/typebox/value';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { OAuthClientIdSchema, OwnerIdSchema } from '#lib/api/identifiers.ts';
import {
  appForDeployment,
  DeploymentTargetSchema,
} from '#lib/mcp/tools/shared/deployment-target.ts';
import { AppHostnamesRepository } from '#repositories/app-hostnames.repository.ts';
import { AppsRepository } from '#repositories/apps.repository.ts';
import { DeploymentsRepository } from '#repositories/deployments.repository.ts';
import { ExportsRepository } from '#repositories/exports.repository.ts';
import { ImageArtifactsRepository } from '#repositories/image-artifacts.repository.ts';
import { AppsService } from '#services/apps.service.ts';
import { DeploymentsService } from '#services/deployments.service.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { ociImage } from '#tests/support/oci-image.ts';
import { TEST_SECRETS_KEY } from '#tests/support/secrets.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;

beforeAll(async () => {
  sql = await startTestDatabase();
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('MCP app creation commits one audit row and MCP redeployments do not create another app', async () => {
  const ownerId = Value.Parse(OwnerIdSchema, 'returning-mcp-owner');
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified")
    VALUES (${ownerId}, 'Owner', 'mcp@example.test', true)`;
  const typed = withTypes<Queries>(sql);
  const noRemoval = {
    remove(): never {
      throw new Error('Creation must not remove data');
    },
  };
  const appsService = new AppsService({
    appsRepo: new AppsRepository(typed),
    hostnamesRepo: new AppHostnamesRepository(typed),
    customHostnamesRepo: noRemoval,
    exportsRepo: new ExportsRepository(typed),
    artifactStorageRepo: noRemoval,
    exportStorageRepo: noRemoval,
    importStorageRepo: noRemoval,
    appHostDomain: 'apps.example.test',
    secretsKey: TEST_SECRETS_KEY,
  });
  const created = await appForDeployment({
    appsService,
    ownerId,
    target: Value.Parse(DeploymentTargetSchema, { name: 'agent-app' }),
  });
  const stored = await new ImageArtifactsRepository(typed).insert({
    appId: created.id,
    ownerId,
    image: ociImage(),
    onlyOne: false,
  });
  if (stored.outcome !== 'created') {
    throw new Error(`Could not register the test artifact: ${stored.outcome}`);
  }
  const deployments = new DeploymentsService({
    deploymentsRepo: new DeploymentsRepository(typed),
  });
  const request = {
    appId: created.id,
    ownerId,
    clientId: Value.Parse(OAuthClientIdSchema, 'mcp-test-client'),
    chatId: undefined,
    artifactId: stored.row.id,
  };
  await deployments.createWithMcpClient(request);
  const existing = await appForDeployment({
    appsService,
    ownerId,
    target: Value.Parse(DeploymentTargetSchema, { appId: created.id }),
  });
  await deployments.createWithMcpClient({ ...request, appId: existing.id });

  const operations = await sql`
    SELECT action, client FROM nibrun.operations WHERE app_id = ${created.id} ORDER BY id
  `;
  expect([...operations]).toEqual([
    { action: 'app.created', client: 'mcp' },
    { action: 'deployment.requested', client: 'mcp' },
    { action: 'deployment.requested', client: 'mcp' },
  ]);
});
