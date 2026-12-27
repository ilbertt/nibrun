import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import type { DeploymentId, HostId } from '@repo/protocol';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { DeploymentInitiator } from '#lib/api/deployment-initiator.ts';
import { OperationClient } from '#lib/operation-client.ts';
import {
  DeploymentsRepository,
  type ReportedDeployment,
} from '#repositories/deployments.repository.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { registerHost } from '#tests/support/hosts.ts';
import { NOT_NULL_VIOLATION, refusedBy } from '#tests/support/postgres.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let HOST_ID: HostId;
let OTHER_HOST_ID: HostId;
let DESTINATION_HOST_ID: HostId;

beforeAll(async function startDatabase() {
  sql = await startTestDatabase();
  HOST_ID = await registerHost({ sql, originId: 'original-host' });
  OTHER_HOST_ID = await registerHost({ sql, originId: 'another-host' });
  DESTINATION_HOST_ID = await registerHost({ sql, originId: 'destination-host' });
}, DATABASE_START_TIMEOUT_MS);

afterAll(async function stopDatabase() {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('moving or clearing an assigned host requires a new deployment', async () => {
  const { deploymentId } = await createDeployedApp({ sql, name: 'fixed-host', hostId: HOST_ID });
  await sql.unsafe('UPDATE nibrun.deployments SET host_id = $1 WHERE id = $2', [
    HOST_ID,
    deploymentId,
  ]);
  for (const hostId of [OTHER_HOST_ID, null]) {
    expect(
      await refusedBy(async function changeHost() {
        await sql.unsafe('UPDATE nibrun.deployments SET host_id = $1 WHERE id = $2', [
          hostId,
          deploymentId,
        ]);
      }),
    ).toBe('deployments_host_immutable');
  }
  await sql.unsafe('UPDATE nibrun.deployments SET host_id = $1 WHERE id = $2', [
    HOST_ID,
    deploymentId,
  ]);
});

test('deployment initiators default to the owner and reject null', async () => {
  const app = await createDeployedApp({ sql, name: 'default-initiator', hostId: HOST_ID });
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  const owned = { appId: app.appId, ownerId: app.ownerId, deploymentId: app.deploymentId };
  expect((await repository.findById(owned))?.initiated_by).toBe(DeploymentInitiator.Owner);
  await expect(
    (async function clearInitiator() {
      await sql.unsafe('UPDATE nibrun.deployments SET initiated_by = NULL WHERE id = $1', [
        app.deploymentId,
      ]);
    })(),
  ).rejects.toMatchObject({ errno: NOT_NULL_VIOLATION });
  expect((await repository.findById(owned))?.initiated_by).toBe(DeploymentInitiator.Owner);
  expect(
    await refusedBy(async function assignUnknownInitiator() {
      await sql.unsafe("UPDATE nibrun.deployments SET initiated_by = 'unknown' WHERE id = $1", [
        app.deploymentId,
      ]);
    }),
  ).toBe('deployments_initiated_by_check');
});

test('a system host migration keeps its initiator while user redeploys and rollbacks use the owner', async () => {
  const app = await createDeployedApp({ sql, name: 'system-host', hostId: HOST_ID });
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  await sql.unsafe("UPDATE nibrun.deployments SET state = 'superseded' WHERE id = $1", [
    app.deploymentId,
  ]);
  const [migrated] = await sql.unsafe(
    `INSERT INTO nibrun.deployments (app_id, artifact_id, config_id, host_id, initiated_by)
     SELECT app_id, artifact_id, config_id, $1, $3
     FROM nibrun.deployments WHERE id = $2 RETURNING id`,
    [DESTINATION_HOST_ID, app.deploymentId, DeploymentInitiator.SystemHostMigration],
  );
  const owned = { appId: app.appId, ownerId: app.ownerId };
  const migrationId = migrated.id as DeploymentId;
  expect((await repository.findById({ ...owned, deploymentId: migrationId }))?.initiated_by).toBe(
    DeploymentInitiator.SystemHostMigration,
  );
  expect((await repository.listByApp(owned))[0]?.initiated_by).toBe(
    DeploymentInitiator.SystemHostMigration,
  );
  const redeployed = await repository.insert({
    client: OperationClient.Cli,
    ...owned,
    artifactId: app.artifactId,
    initialDataFrom: null,
    onlyOne: false,
  });
  expect(redeployed.outcome).toBe('created');
  expect(redeployed.outcome === 'created' ? redeployed.row.initiated_by : undefined).toBe(
    DeploymentInitiator.Owner,
  );
  const rollback = await repository.insertRollback({
    client: OperationClient.Cli,
    ...owned,
    rollbackOf: migrationId,
  });
  expect(rollback?.initiated_by).toBe(DeploymentInitiator.Owner);
  expect([
    ...(await sql.unsafe(
      'SELECT action, client, deployment_id FROM nibrun.operations WHERE app_id = $1 ORDER BY id',
      [app.appId],
    )),
  ]).toEqual([
    { action: 'deployment.requested', client: 'system', deployment_id: migrationId },
    {
      action: 'deployment.requested',
      client: 'cli',
      deployment_id: redeployed.outcome === 'created' ? redeployed.row.id : null,
    },
    { action: 'deployment.rollback.requested', client: 'cli', deployment_id: rollback?.id },
  ]);
  expect((await repository.findById({ ...owned, deploymentId: migrationId }))?.initiated_by).toBe(
    DeploymentInitiator.SystemHostMigration,
  );
});

test('an execution cannot be assigned to an unregistered host', async () => {
  const app = await createDeployedApp({ sql, name: 'unknown-host', hostId: HOST_ID });
  await sql.unsafe("UPDATE nibrun.deployments SET state = 'superseded' WHERE id = $1", [
    app.deploymentId,
  ]);
  expect(
    await refusedBy(async function assignUnknownHost() {
      await sql.unsafe(
        `INSERT INTO nibrun.deployments (app_id, artifact_id, config_id, host_id)
      SELECT app_id, artifact_id, config_id, $1 FROM nibrun.deployments WHERE id = $2`,
        [Bun.randomUUIDv7(), app.deploymentId],
      );
    }),
  ).toBe('deployments_host_id_fkey');
});

test('every new deployment must include an assigned host', async () => {
  const app = await createDeployedApp({ sql, name: 'required-host', hostId: HOST_ID });
  await sql.unsafe("UPDATE nibrun.deployments SET state = 'superseded' WHERE id = $1", [
    app.deploymentId,
  ]);
  await expect(
    (async function insertWithoutHost() {
      await sql.unsafe(
        `INSERT INTO nibrun.deployments (app_id, artifact_id, config_id)
      SELECT app_id, artifact_id, config_id FROM nibrun.deployments WHERE id = $1`,
        [app.deploymentId],
      );
    })(),
  ).rejects.toMatchObject({ errno: NOT_NULL_VIOLATION });
});

test('a referenced host cannot be deleted', async () => {
  const { deploymentId } = await createDeployedApp({ sql, name: 'retained-host', hostId: HOST_ID });
  await sql.unsafe('UPDATE nibrun.deployments SET host_id = $1 WHERE id = $2', [
    HOST_ID,
    deploymentId,
  ]);
  expect(
    await refusedBy(async function deleteReferencedHost() {
      await sql.unsafe('DELETE FROM nibrun.hosts WHERE id = $1', [HOST_ID]);
    }),
  ).toBe('deployments_host_id_fkey');
});

test('registration preserves a UUIDv7 identity across renewals and API restarts', async () => {
  const originId = crypto.randomUUID();
  const hostId = await registerHost({ sql, originId });
  const [registered] = await sql.unsafe(
    'SELECT *, uuid_extract_version(id) AS version FROM nibrun.hosts WHERE id = $1',
    [hostId],
  );
  expect(registered).toMatchObject({ id: hostId, origin_id: originId, version: 7 });
  expect(registered.created_at).toBeInstanceOf(Date);
  expect(await registerHost({ sql, originId })).toBe(hostId);
  expect(await registerHost({ sql, originId: hostId })).toBe(hostId);
  const [count] = await sql.unsafe(
    'SELECT count(*)::integer AS count FROM nibrun.hosts WHERE origin_id = $1',
    [originId],
  );
  expect(count.count).toBe(1);
});

test('concurrent registrations share one origin and canonical identity', async () => {
  const originId = 'concurrent-origin';
  const [first, second] = await Promise.all([
    registerHost({ sql, originId }),
    registerHost({ sql, originId }),
  ]);
  expect(first).toBe(second);
  const rows = await sql.unsafe('SELECT id FROM nibrun.hosts WHERE origin_id = $1', [originId]);
  expect([...rows]).toEqual([{ id: first }]);
});

test('a redeploy inherits the previous execution host', async () => {
  const app = await createDeployedApp({ sql, name: 'redeploy-host', hostId: HOST_ID });
  await sql.unsafe('UPDATE nibrun.deployments SET host_id = $1 WHERE id = $2', [
    HOST_ID,
    app.deploymentId,
  ]);
  const deployed = await new DeploymentsRepository(withTypes<Queries>(sql)).insert({
    client: OperationClient.Cli,
    appId: app.appId,
    ownerId: app.ownerId,
    artifactId: app.artifactId,
    initialDataFrom: null,
    onlyOne: false,
  });
  expect(deployed.outcome).toBe('created');
  const [current] = await sql.unsafe(
    'SELECT host_id FROM nibrun.deployments WHERE app_id = $1 ORDER BY id DESC LIMIT 1',
    [app.appId],
  );
  expect(current.host_id).toBe(HOST_ID);
});

test('an artifact rollback keeps the current host rather than replaying the original host', async () => {
  const app = await createDeployedApp({ sql, name: 'rollback-host', hostId: HOST_ID });
  await sql.unsafe('UPDATE nibrun.deployments SET host_id = $1, state = $2 WHERE id = $3', [
    HOST_ID,
    'superseded',
    app.deploymentId,
  ]);
  await sql.unsafe(
    `INSERT INTO nibrun.deployments (app_id, artifact_id, config_id, host_id)
     SELECT app_id, artifact_id, config_id, $1 FROM nibrun.deployments WHERE id = $2`,
    [DESTINATION_HOST_ID, app.deploymentId],
  );
  const replayed = await new DeploymentsRepository(withTypes<Queries>(sql)).insertRollback({
    client: OperationClient.Cli,
    appId: app.appId,
    ownerId: app.ownerId,
    rollbackOf: app.deploymentId,
  });
  expect(replayed).not.toBeNull();
  const [current] = await sql.unsafe('SELECT host_id FROM nibrun.deployments WHERE id = $1', [
    replayed!.id,
  ]);
  expect(current.host_id).toBe(DESTINATION_HOST_ID);
});

test('a host lifecycle pass cannot inspect deployments assigned to another host', async () => {
  const app = await createDeployedApp({ sql, name: 'scoped-live-host', hostId: HOST_ID });
  await sql.unsafe('UPDATE nibrun.deployments SET host_id = $1 WHERE id = $2', [
    HOST_ID,
    app.deploymentId,
  ]);
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  expect(await repository.listLive({ hostId: HOST_ID })).toContainEqual(
    expect.objectContaining({ id: app.deploymentId }),
  );
  expect(await repository.listLive({ hostId: OTHER_HOST_ID })).not.toContainEqual(
    expect.objectContaining({ id: app.deploymentId }),
  );
});

test('a foreign host cannot report, activate or fail an assigned deployment', async () => {
  const app = await createDeployedApp({ sql, name: 'scoped-write-host', hostId: HOST_ID });
  await sql.unsafe('UPDATE nibrun.deployments SET host_id = $1 WHERE id = $2', [
    HOST_ID,
    app.deploymentId,
  ]);
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  const [before] = await sql.unsafe('SELECT * FROM nibrun.deployments WHERE id = $1', [
    app.deploymentId,
  ]);
  await repository.applyReport({
    reported: [{ ...deploymentReport(app.deploymentId), activatedAt: new Date() }],
    hostId: OTHER_HOST_ID,
  });
  await repository.fail({
    deploymentId: app.deploymentId,
    message: 'A different host did not start it.',
    hostId: OTHER_HOST_ID,
  });
  const [unchanged] = await sql.unsafe('SELECT * FROM nibrun.deployments WHERE id = $1', [
    app.deploymentId,
  ]);
  expect(unchanged).toEqual(before);
  await repository.applyReport({ reported: [deploymentReport(app.deploymentId)], hostId: HOST_ID });
  const [updated] = await sql.unsafe('SELECT restart_count FROM nibrun.deployments WHERE id = $1', [
    app.deploymentId,
  ]);
  expect(updated.restart_count).toBe(1);
});

test('only the first release with a running instance converts the account', async () => {
  const app = await createDeployedApp({ sql, name: 'first-running', hostId: HOST_ID });
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  const request = {
    appId: app.appId,
    ownerId: app.ownerId,
    client: OperationClient.Cli,
    artifactId: app.artifactId,
    initialDataFrom: null,
    onlyOne: false,
  };
  await repository.fail({ deploymentId: app.deploymentId, hostId: HOST_ID, message: 'No probe' });
  const first = await repository.insert(request);
  if (first.outcome !== 'created') {
    throw new Error(`Expected a deployment, got ${first.outcome}`);
  }
  const firstReport = {
    ...deploymentReport(first.row.id),
    activatedAt: new Date('2026-01-01T00:00:00Z'),
  };
  await repository.applyReport({
    reported: [{ ...firstReport, instanceState: 'idle' }],
    hostId: HOST_ID,
  });
  expect(await deploymentActivations(app.ownerId)).toEqual([]);

  await Promise.all([
    repository.applyReport({ reported: [{ ...firstReport, activatedAt: null }], hostId: HOST_ID }),
    repository.applyReport({ reported: [{ ...firstReport, activatedAt: null }], hostId: HOST_ID }),
  ]);
  expect(await deploymentActivations(app.ownerId)).toEqual([{ deployment_id: first.row.id }]);
  expect(
    (await repository.findById({ ...request, deploymentId: first.row.id }))?.activated_at,
  ).toEqual(firstReport.activatedAt);

  const next = await repository.insert(request);
  if (next.outcome !== 'created') {
    throw new Error(`Expected a redeployment, got ${next.outcome}`);
  }
  await repository.applyReport({
    reported: [{ ...firstReport, deploymentId: next.row.id }],
    hostId: HOST_ID,
  });
  expect(await deploymentActivations(app.ownerId)).toEqual([{ deployment_id: first.row.id }]);
});

test('redeploying a previously activated app does not convert its new owner', async () => {
  const app = await createDeployedApp({ sql, name: 'previously-activated', hostId: HOST_ID });
  await sql`UPDATE nibrun.deployments SET activated_at = now() WHERE id = ${app.deploymentId}`;
  const repository = new DeploymentsRepository(withTypes<Queries>(sql));
  const next = await repository.insert({
    appId: app.appId,
    ownerId: app.ownerId,
    client: OperationClient.Mcp,
    artifactId: app.artifactId,
    initialDataFrom: null,
    onlyOne: false,
  });
  if (next.outcome !== 'created') {
    throw new Error(`Expected a redeployment, got ${next.outcome}`);
  }
  await repository.applyReport({
    reported: [{ ...deploymentReport(next.row.id), activatedAt: new Date() }],
    hostId: HOST_ID,
  });
  expect(await deploymentActivations(app.ownerId)).toEqual([]);
});

async function deploymentActivations(ownerId: string) {
  const rows = await sql<{ deployment_id: string }[]>`
    SELECT deployment_id FROM nibrun.first_deployment_activations WHERE owner_id = ${ownerId}
  `;
  return [...rows];
}

function deploymentReport(deploymentId: DeploymentId): ReportedDeployment {
  return {
    deploymentId,
    state: 'running',
    instanceState: 'running',
    hostPort: null,
    guestIpv4: null,
    publicIpv4: null,
    extraPublicPort: null,
    restartCount: 1,
    message: null,
    startedAt: null,
    lastHealthyAt: null,
    activatedAt: null,
  };
}
