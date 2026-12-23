import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { ConflictError } from '#lib/errors.ts';
import { OperationClient } from '#lib/operation-client.ts';
import { ActivationRepository } from '#repositories/activation.repository.ts';
import { AgentRepository } from '#repositories/agent.repository.ts';
import { AppsRepository } from '#repositories/apps.repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';
import { TEST_SECRETS_KEY } from '#tests/support/secrets.ts';
import { subscribe } from '#tests/support/subscription.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let apps: AppsRepository;
let subscriptions: SubscriptionsRepository;
let activation: ActivationRepository;
let agent: AgentRepository;

beforeAll(async () => {
  sql = await startTestDatabase();
  const typed = withTypes<Queries>(sql);
  apps = new AppsRepository(typed);
  subscriptions = new SubscriptionsRepository(typed);
  activation = new ActivationRepository(typed);
  agent = new AgentRepository({ sql: typed, secretsKey: TEST_SECRETS_KEY });
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

async function siblings(name: string) {
  const first = await createDeployedApp({ sql, name: `${name}-first`, hostId: TEST_HOST_ID });
  const second = await createDeployedApp({ sql, name: `${name}-second`, hostId: TEST_HOST_ID });
  const { ownerId } = first;
  await sql`UPDATE nibrun.apps SET owner_id = ${ownerId} WHERE id = ${second.appId}`;
  await subscribe({ sql, ownerId, plan: 'pro' });
  const snapshot = await subscriptions.findByOwner({ ownerId });
  if (!snapshot) {
    throw new Error('Missing subscription fixture');
  }
  return { ownerId, first: first.appId, second: second.appId, snapshot };
}

test('clock expiry suspends newer apps, keeps their volumes, and refuses a premature resume', async () => {
  const { ownerId, first, second } = await siblings('elapsed');
  await sql`UPDATE nibrun.apps SET activation = 'always' WHERE id = ${first}`;
  await sql`UPDATE nibrun.subscriptions SET ends_at = now() - interval '1 minute' WHERE owner_id = ${ownerId}`;
  const sweep = { limit: 8 };
  await apps.expirePlans(sweep);
  await apps.expirePlans(sweep);
  expect(await apps.findById({ ownerId, appId: first })).toMatchObject({
    state: 'active',
    activation: 'always',
  });
  const target = { ownerId, appId: second };
  expect(await apps.findById(target)).toMatchObject({ state: 'suspended' });
  const desired = await agent.desiredState({ hostId: TEST_HOST_ID, retainedDeploymentsPerApp: 2 });
  expect(desired.instances.find((row) => row.appId === second)?.desiredState).toBe('stopped');
  expect(desired.volumes.find((row) => row.appId === second)?.desiredState).toBe('present');
  const edits =
    await sql`SELECT client FROM nibrun.operations WHERE app_id = ${second} AND action = 'app.suspended'`;
  expect(edits).toEqual([{ client: 'system' }]);
  function resume() {
    return apps.updateState({
      ...target,
      state: 'active',
      from: ['suspended'],
      client: OperationClient.Cli,
    });
  }
  await expect(resume()).rejects.toBeInstanceOf(ConflictError);
  await sql`UPDATE nibrun.apps SET state = 'deleting' WHERE id = ${first}`;
  expect(await resume()).toMatchObject({ state: 'active' });
});

test('downgrades keep the oldest slot, respect grandfathered capacity and ignore stale events', async () => {
  const { ownerId, first, second, snapshot } = await siblings('transition');
  const grandfathered = 3;
  await sql`UPDATE nibrun.profiles SET apps_limit_override = ${grandfathered} WHERE owner_id = ${ownerId}`;
  for (const appId of [second, first]) {
    expect(
      await activation.change({
        ownerId,
        appId,
        client: OperationClient.Cli,
        activation: 'always',
      }),
    ).toBe('accepted');
  }
  const later = new Date(snapshot.observed_at.getTime() + 1);
  expect(
    await subscriptions.save({
      ownerId,
      snapshot: { ...snapshot, plan_id: 'hobby', observed_at: later },
    }),
  ).toBe(true);
  expect(await apps.findById({ ownerId, appId: second })).toMatchObject({ activation: 'always' });
  expect(await apps.findById({ ownerId, appId: first })).toMatchObject({
    activation: 'on-request',
  });
  expect(await subscriptions.save({ ownerId, snapshot: { ...snapshot, status: 'canceled' } })).toBe(
    false,
  );
  expect(await apps.findById({ ownerId, appId: second })).toMatchObject({ activation: 'always' });
  expect(
    await subscriptions.save({
      ownerId,
      snapshot: { ...snapshot, status: 'canceled', observed_at: new Date(later.getTime() + 1) },
    }),
  ).toBe(true);
  expect(await apps.findById({ ownerId, appId: second })).toMatchObject({
    activation: 'on-request',
    state: 'active',
  });
  expect(await apps.appsAllowed({ ownerId })).toBe(grandfathered);
});

test('a zero Free override suspends even the oldest app on expiry and blocks resume', async () => {
  const { ownerId, first } = await siblings('blocked');
  await sql`UPDATE nibrun.profiles SET apps_limit_override = 0 WHERE owner_id = ${ownerId}`;
  expect(await apps.appsAllowed({ ownerId })).toBeNull();
  await sql`UPDATE nibrun.subscriptions SET ends_at = now() - interval '1 minute' WHERE owner_id = ${ownerId}`;
  await apps.expirePlans({ limit: 8 });
  expect(await apps.appsAllowed({ ownerId })).toBe(0);
  expect(await apps.findById({ ownerId, appId: first })).toMatchObject({ state: 'suspended' });
  await expect(
    apps.updateState({
      ownerId,
      appId: first,
      state: 'active',
      from: ['suspended'],
      client: OperationClient.Cli,
    }),
  ).rejects.toBeInstanceOf(ConflictError);
});

test('one cancellation audits every released slot and renewal permits an explicit resume', async () => {
  const { ownerId, first, second, snapshot } = await siblings('multiple');
  for (const appId of [first, second]) {
    await activation.change({ appId, ownerId, client: OperationClient.Cli, activation: 'always' });
  }
  const observed = snapshot.observed_at.getTime() + 1;
  await subscriptions.save({
    ownerId,
    snapshot: { ...snapshot, status: 'canceled', observed_at: new Date(observed) },
  });
  const releases = await sql`SELECT app_id FROM nibrun.operations
    WHERE client = 'system' AND action = 'app.updated' AND app_id IN (${first}, ${second}) ORDER BY app_id`;
  expect(releases).toEqual([{ app_id: first }, { app_id: second }]);
  await subscriptions.save({
    ownerId,
    snapshot: { ...snapshot, observed_at: new Date(observed + 1) },
  });
  const target = { ownerId, appId: second };
  expect(await apps.findById(target)).toMatchObject({
    state: 'suspended',
    activation: 'on-request',
  });
  expect(
    await apps.updateState({
      ...target,
      state: 'active',
      from: ['suspended'],
      client: OperationClient.Cli,
    }),
  ).toMatchObject({ state: 'active', activation: 'on-request' });
});
