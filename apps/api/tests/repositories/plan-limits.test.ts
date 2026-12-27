import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { ConflictError } from '#lib/errors.ts';
import { OperationClient } from '#lib/operation-client.ts';
import { type Benefits, benefitTotals } from '#lib/polar/benefits.ts';
import { AgentRepository } from '#repositories/agent.repository.ts';
import { AppsRepository } from '#repositories/apps.repository.ts';
import {
  type SubscriptionSnapshot,
  SubscriptionsRepository,
} from '#repositories/subscriptions.repository.ts';
import { grant } from '#tests/support/benefits.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';
import { TEST_SECRETS_KEY } from '#tests/support/secrets.ts';
import { subscribe } from '#tests/support/subscription.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let apps: AppsRepository;
let subscriptions: SubscriptionsRepository;
let agent: AgentRepository;

beforeAll(async () => {
  sql = await startTestDatabase();
  const typed = withTypes<Queries>(sql);
  apps = new AppsRepository(typed);
  subscriptions = new SubscriptionsRepository(typed);
  agent = new AgentRepository({ sql: typed, secretsKey: TEST_SECRETS_KEY });
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

async function appPair(name: string) {
  const first = await createDeployedApp({ sql, name: `${name}-first`, hostId: TEST_HOST_ID });
  const second = await createDeployedApp({ sql, name: `${name}-second`, hostId: TEST_HOST_ID });
  const { ownerId } = first;
  await sql`UPDATE nibrun.apps SET owner_id = ${ownerId} WHERE id = ${second.appId}`;
  return { ownerId, first: first.appId, second: second.appId };
}

async function siblings(name: string) {
  const { ownerId, first, second } = await appPair(name);
  await subscribe({ sql, ownerId, plan: 'pro' });
  const snapshot = await subscriptions.findByOwner({ ownerId });
  if (!snapshot) {
    throw new Error('Missing subscription fixture');
  }
  return { ownerId, first, second, snapshot };
}

function observe({
  ownerId,
  snapshot,
  benefits,
}: {
  ownerId: OwnerId;
  snapshot: SubscriptionSnapshot;
  benefits?: Partial<Benefits>;
}) {
  return subscriptions.observe({
    ownerId,
    customerId: snapshot.polar_customer_id,
    observedAt: snapshot.observed_at,
    snapshot,
    benefits: { ...benefitTotals([]), ...benefits },
  });
}

test('a bounded sweep reaches Free owners without Polar and skips already suspended excess apps', async () => {
  const free = await appPair('free-apps');
  const slot = await createDeployedApp({ sql, name: 'free-slot', hostId: TEST_HOST_ID });
  await sql`UPDATE nibrun.apps SET activation = 'always' WHERE id = ${slot.appId}`;
  await grant({ sql, ownerId: slot.ownerId, benefits: {} });

  const sweep = { limit: 1 };
  await apps.expirePlans(sweep);
  const changes = await sql`SELECT action FROM nibrun.operations
    WHERE client = 'system' AND app_id IN (${free.second}, ${slot.appId})`;
  expect(changes).toHaveLength(1);
  await apps.expirePlans(sweep);
  expect(await apps.findById({ ownerId: free.ownerId, appId: free.first })).toMatchObject({
    state: 'active',
  });
  expect(await apps.findById({ ownerId: free.ownerId, appId: free.second })).toMatchObject({
    state: 'suspended',
  });
  expect(await apps.findById({ ownerId: slot.ownerId, appId: slot.appId })).toMatchObject({
    state: 'active',
    activation: 'on-request',
  });
});

test('the sweep respects Free grants and current subscriptions and excludes anonymous owners', async () => {
  const covered = await appPair('covered');
  await grant({ sql, ownerId: covered.ownerId, benefits: { extra_apps: 1, extra_always_on: 1 } });
  const paid = await siblings('current');
  const anonymous = await createDeployedApp({ sql, name: 'anonymous', hostId: TEST_HOST_ID });
  await sql`UPDATE auth."user" SET "isAnonymous" = true WHERE id = ${anonymous.ownerId}`;
  await sql`UPDATE nibrun.apps SET activation = 'always'
    WHERE id IN (${covered.second}, ${paid.second}, ${anonymous.appId})`;

  await apps.expirePlans({ limit: 8 });
  for (const { ownerId, appId } of [
    { ownerId: covered.ownerId, appId: covered.second },
    { ownerId: paid.ownerId, appId: paid.second },
    anonymous,
  ]) {
    expect(await apps.findById({ ownerId, appId })).toMatchObject({
      state: 'active',
      activation: 'always',
    });
  }
});

test('clock expiry enforces purchased RAM even when a single app fits Free', async () => {
  const { ownerId, appId } = await createDeployedApp({
    sql,
    name: 'memory-expiry',
    hostId: TEST_HOST_ID,
    memoryMib: 768,
  });
  await grant({ sql, ownerId, benefits: { extra_memory_mib: 256 } });
  await subscribe({ sql, ownerId, plan: 'hobby' });
  await sql`UPDATE nibrun.subscriptions SET purchased_memory_mib = 256 WHERE owner_id = ${ownerId}`;
  expect(await subscriptions.plan(ownerId)).toMatchObject({ extraMemoryMib: 512 });
  await sql`UPDATE nibrun.subscriptions SET ends_at = now() WHERE owner_id = ${ownerId}`;
  await apps.expirePlans({ limit: 8 });
  expect(await subscriptions.plan(ownerId)).toMatchObject({ extraMemoryMib: 256 });
  expect(await apps.findById({ ownerId, appId })).toMatchObject({ state: 'suspended' });
});

test('clock expiry suspends newer apps, keeps their volumes, and refuses a premature resume', async () => {
  const { ownerId, first, second } = await siblings('elapsed');
  await grant({ sql, ownerId, benefits: { extra_always_on: 1 } });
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

test('downgrades keep the oldest app always on, respect Polar capacity and ignore stale events', async () => {
  const { ownerId, first, second, snapshot } = await siblings('transition');
  const benefits = { extra_apps: 2 };
  for (const appId of [second, first]) {
    expect(
      await apps.update({
        ownerId,
        appId,
        client: OperationClient.Cli,
        patch: { name: undefined, activation: 'always' },
      }),
    ).toMatchObject({ activation: 'always' });
  }
  const later = new Date(snapshot.observed_at.getTime() + 1);
  expect(
    await observe({
      ownerId,
      benefits,
      snapshot: { ...snapshot, plan_id: 'hobby', observed_at: later },
    }),
  ).toBe(true);
  expect(await apps.findById({ ownerId, appId: first })).toMatchObject({ activation: 'always' });
  expect(await apps.findById({ ownerId, appId: second })).toMatchObject({
    activation: 'on-request',
  });
  expect(await observe({ ownerId, snapshot: { ...snapshot, status: 'canceled' } })).toBe(false);
  expect(await apps.findById({ ownerId, appId: first })).toMatchObject({ activation: 'always' });
  expect(
    await observe({
      ownerId,
      benefits,
      snapshot: { ...snapshot, status: 'canceled', observed_at: new Date(later.getTime() + 1) },
    }),
  ).toBe(true);
  expect(await apps.findById({ ownerId, appId: second })).toMatchObject({
    activation: 'on-request',
    state: 'active',
  });
  expect(await apps.appsAllowed({ ownerId })).toBe(1 + benefits.extra_apps);
});

test('revoking Free capacity without a subscription suspends excess apps and releases slots', async () => {
  const { ownerId, first, second, snapshot } = await siblings('free-revoke');
  await sql`DELETE FROM nibrun.subscriptions WHERE owner_id = ${ownerId}`;
  const target = { ownerId, customerId: snapshot.polar_customer_id, snapshot: null };
  await subscriptions.observe({
    ...target,
    observedAt: new Date(1),
    benefits: { ...benefitTotals([]), extra_apps: 1, extra_always_on: 1 },
  });
  expect(
    await apps.update({
      ownerId,
      appId: first,
      client: OperationClient.Cli,
      patch: { name: undefined, activation: 'always' },
    }),
  ).toMatchObject({ activation: 'always' });
  await subscriptions.observe({ ...target, observedAt: new Date(2), benefits: benefitTotals([]) });
  expect(await apps.appsAllowed({ ownerId })).toBe(1);
  expect(await apps.findById({ ownerId, appId: first })).toMatchObject({
    state: 'active',
    activation: 'on-request',
  });
  expect(await apps.findById({ ownerId, appId: second })).toMatchObject({ state: 'suspended' });
  await expect(
    apps.updateState({
      ownerId,
      appId: second,
      state: 'active',
      from: ['suspended'],
      client: OperationClient.Cli,
    }),
  ).rejects.toBeInstanceOf(ConflictError);
});

test('one cancellation audits every released slot and renewal permits an explicit resume', async () => {
  const { ownerId, first, second, snapshot } = await siblings('multiple');
  for (const appId of [first, second]) {
    await apps.update({
      appId,
      ownerId,
      client: OperationClient.Cli,
      patch: { name: undefined, activation: 'always' },
    });
  }
  const observed = snapshot.observed_at.getTime() + 1;
  await observe({
    ownerId,
    snapshot: { ...snapshot, status: 'canceled', observed_at: new Date(observed) },
  });
  const releases = await sql`SELECT app_id FROM nibrun.operations
    WHERE client = 'system' AND action = 'app.updated' AND app_id IN (${first}, ${second}) ORDER BY app_id`;
  expect(releases).toEqual([{ app_id: first }, { app_id: second }]);
  await observe({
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
