import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { ConflictError } from '#lib/errors.ts';
import { OperationClient } from '#lib/operation-client.ts';
import { benefitTotals } from '#lib/polar/benefits.ts';
import { AgentRepository } from '#repositories/agent.repository.ts';
import { AppsRepository } from '#repositories/apps.repository.ts';
import { DeploymentsRepository } from '#repositories/deployments.repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';
import { grant } from '#tests/support/benefits.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';
import { TEST_SECRETS_KEY } from '#tests/support/secrets.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
const client = OperationClient.Dashboard;
const base = 256;
const upgraded = 512;

beforeAll(async () => {
  sql = await startTestDatabase();
}, DATABASE_START_TIMEOUT_MS);
afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('a combined edit spends neither a slot nor memory unless both are available', async () => {
  const { appId, ownerId } = await createDeployedApp({
    sql,
    name: 'combined',
    hostId: TEST_HOST_ID,
  });
  const apps = new AppsRepository(withTypes<Queries>(sql));
  const target = { appId, ownerId, client };
  const patch = { name: undefined, activation: 'always', memoryMib: upgraded } as const;
  const before = await apps.findById(target);
  for (const benefits of [{ extra_always_on: 1 }, { extra_memory_mib: base }]) {
    await grant({ sql, ownerId, benefits });
    await expect(apps.update({ ...target, patch })).rejects.toBeInstanceOf(ConflictError);
    expect(await apps.findById(target)).toEqual(before);
  }
  await grant({ sql, ownerId, benefits: { extra_always_on: 1, extra_memory_mib: base } });
  expect(await apps.update({ ...target, patch })).toMatchObject({
    activation: 'always',
    memory_mib: upgraded,
  });
});

test('concurrent app selections cannot spend the same Free memory benefit twice', async () => {
  const first = await createDeployedApp({ sql, name: 'first', hostId: TEST_HOST_ID });
  const second = await createDeployedApp({ sql, name: 'second', hostId: TEST_HOST_ID });
  const { ownerId } = first;
  await sql`UPDATE nibrun.apps SET owner_id=${ownerId} WHERE id=${second.appId}`;
  const apps = new AppsRepository(withTypes<Queries>(sql));
  const patch = { name: undefined, memoryMib: upgraded };
  await expect(apps.update({ client, ownerId, appId: first.appId, patch })).rejects.toBeInstanceOf(
    ConflictError,
  );
  await grant({ sql, ownerId, benefits: { extra_apps: 1, extra_memory_mib: base } });
  const results = await Promise.allSettled(
    [first, second].map(({ appId }) => apps.update({ client, ownerId, appId, patch })),
  );
  expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect((await apps.listByOwner({ ownerId })).map((row) => row.memory_mib).sort()).toEqual([
    base,
    upgraded,
  ]);
});

test('a pinned deployment holds RAM until replaced and a rollback cannot recover a released upgrade', async () => {
  const { appId, ownerId, deploymentId, artifactId } = await createDeployedApp({
    sql,
    name: 'pinned',
    hostId: TEST_HOST_ID,
    memoryMib: upgraded,
  });
  const typed = withTypes<Queries>(sql);
  const apps = new AppsRepository(typed);
  const deployments = new DeploymentsRepository(typed);
  const agent = new AgentRepository({ sql: typed, secretsKey: TEST_SECRETS_KEY });
  const subscriptions = new SubscriptionsRepository(typed);
  const customerId = crypto.randomUUID();
  const target = { appId, ownerId, client };
  const billing = { ownerId, customerId, snapshot: null };
  await subscriptions.observe({
    ...billing,
    observedAt: new Date(1),
    benefits: { ...benefitTotals([]), extra_memory_mib: base },
  });
  await apps.update({ ...target, patch: { name: undefined, memoryMib: base } });
  await subscriptions.observe({ ...billing, observedAt: new Date(2), benefits: benefitTotals([]) });
  expect(await apps.findById(target)).toMatchObject({ state: 'suspended' });
  function resume() {
    return apps.updateState({ ...target, state: 'active', from: ['suspended'] });
  }
  await expect(resume()).rejects.toBeInstanceOf(ConflictError);
  expect(
    (await deployments.insert({ ...target, artifactId, onlyOne: false, initialDataFrom: null }))
      .outcome,
  ).toBe('created');
  await resume();
  const rollback = await deployments.insertRollback({ ...target, rollbackOf: deploymentId });
  expect(rollback?.memory_mib).toBe(base);
  const desired = await agent.desiredState({ hostId: TEST_HOST_ID, retainedDeploymentsPerApp: 2 });
  expect(desired.instances.find((row) => row.appId === appId)?.config.resources.memoryMib).toBe(
    base,
  );
});
