import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { AccountRepository } from '#repositories/account.repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';
import { AccountService } from '#services/account.service.ts';
import { grant } from '#tests/support/benefits.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let service: AccountService;

beforeAll(async () => {
  sql = await startTestDatabase();
  const typed = withTypes<Queries>(sql);
  service = new AccountService({
    account: new AccountRepository(typed),
    subscriptions: new SubscriptionsRepository(typed),
  });
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('Free benefits belong to the account while usage follows the selected app', async () => {
  const { ownerId, appId } = await createDeployedApp({
    sql,
    name: 'granted',
    hostId: TEST_HOST_ID,
  });
  const other = await createDeployedApp({ sql, name: 'other', hostId: TEST_HOST_ID });
  await grant({
    sql,
    ownerId,
    benefits: { extra_apps: 7, extra_custom_domains: 2, extra_always_on: 1, extra_memory_mib: 256 },
  });
  await sql`UPDATE nibrun.profiles SET feature_custom_buckets_allowed = true
    WHERE owner_id = ${ownerId}`;
  await sql`UPDATE nibrun.apps SET activation = 'always' WHERE id = ${appId}`;
  expect(await service.get({ ownerId })).toEqual({
    billing: { planId: 'free', subscription: null },
    capacity: {
      purchased: { alwaysOn: 0, memoryMib: 0 },
      complimentary: { alwaysOn: 1, memoryMib: 256 },
      allocated: { alwaysOn: 1, memoryMib: 0 },
      available: { alwaysOn: 0, memoryMib: 256 },
    },
    limits: { apps: 8, awake: 8, alwaysOn: 1, customDomains: 2, extraMemoryMib: 256 },
    features: { customDomains: true, customBuckets: true },
    allocations: [{ appId, alwaysOn: true, memoryMib: 256 }],
  });
  expect(await service.get({ ownerId: other.ownerId })).toMatchObject({
    allocations: [],
    limits: { apps: 1, extraMemoryMib: 0 },
  });
  await sql`UPDATE nibrun.apps SET state = 'deleted' WHERE id = ${appId}`;
  expect((await service.get({ ownerId })).allocations).toEqual([]);
});

test('extra memory use does not create an always-on slot', async () => {
  const { ownerId, appId } = await createDeployedApp({
    sql,
    name: 'memory',
    hostId: TEST_HOST_ID,
    memoryMib: 512,
  });
  expect((await service.get({ ownerId })).allocations).toEqual([
    { appId, alwaysOn: false, memoryMib: 512 },
  ]);
  expect((await service.get({ ownerId })).capacity).toMatchObject({
    allocated: { alwaysOn: 0, memoryMib: 256 },
    available: { alwaysOn: 0, memoryMib: 0 },
  });
});

test('subscription recovery is visible without granting unpaid capacity and clears on payment', async () => {
  const { ownerId } = await createDeployedApp({ sql, name: 'recovery', hostId: TEST_HOST_ID });
  expect((await service.billing(ownerId)).recoveryStatus).toBeNull();
  await sql`INSERT INTO nibrun.subscriptions
    (owner_id, polar_customer_id, polar_subscription_id, plan_id, status,
     current_period_end, cancel_at_period_end, observed_at, purchased_memory_mib)
    VALUES (${ownerId}, gen_random_uuid(), gen_random_uuid(), 'pro', 'past_due',
            now() + interval '1 month', false, now(), 512)`;
  for (const status of ['past_due', 'paused']) {
    await sql`UPDATE nibrun.subscriptions SET status = ${status} WHERE owner_id = ${ownerId}`;
    expect(await service.billing(ownerId)).toMatchObject({
      planId: 'free',
      recoveryStatus: status,
      subscription: null,
      monthlyUsd: 0,
      limits: { apps: 1, extraMemoryMib: 0 },
    });
  }
  await sql`UPDATE nibrun.subscriptions SET status = 'active' WHERE owner_id = ${ownerId}`;
  expect(await service.billing(ownerId)).toMatchObject({
    planId: 'pro',
    recoveryStatus: null,
    subscription: { status: 'active' },
    limits: { apps: null, extraMemoryMib: 512 },
  });
  await sql`UPDATE nibrun.subscriptions SET status = 'canceled' WHERE owner_id = ${ownerId}`;
  expect((await service.billing(ownerId)).recoveryStatus).toBeNull();
});

test('a scheduled cancellation keeps paid access until the earlier of the period or access end', async () => {
  const { ownerId } = await createDeployedApp({ sql, name: 'paid', hostId: TEST_HOST_ID });
  const periodEnd = new Date();
  periodEnd.setUTCDate(periodEnd.getUTCDate() + 1);
  await sql`INSERT INTO nibrun.subscriptions
    (owner_id, polar_customer_id, polar_subscription_id, plan_id, status,
     current_period_end, cancel_at_period_end, ends_at, observed_at)
    VALUES (${ownerId}, gen_random_uuid(), gen_random_uuid(), 'pro', 'active',
            ${periodEnd}, true, now() + interval '1 hour', now())`;
  await grant({ sql, ownerId, benefits: { extra_apps: 2, extra_always_on: 1 } });
  expect(await service.billing(ownerId)).toMatchObject({
    planId: 'pro',
    addOns: { alwaysOn: 0, memoryMib: 0 },
    monthlyUsd: 15,
    limits: { awake: 18, alwaysOn: 6 },
    subscription: { cancelAtPeriodEnd: true },
  });
  expect(await service.get({ ownerId })).toEqual({
    billing: {
      planId: 'pro',
      subscription: {
        status: 'active',
        currentPeriodEnd: periodEnd.toISOString(),
        cancelAtPeriodEnd: true,
      },
    },
    capacity: {
      purchased: { alwaysOn: 0, memoryMib: 0 },
      complimentary: { alwaysOn: 1, memoryMib: 0 },
      allocated: { alwaysOn: 0, memoryMib: 0 },
      available: { alwaysOn: 6, memoryMib: 0 },
    },
    limits: { apps: null, awake: 18, alwaysOn: 6, customDomains: 2, extraMemoryMib: 0 },
    features: { customDomains: true, customBuckets: false },
    allocations: [],
  });
  const free = { planId: 'free', subscription: null } as const;
  await sql`UPDATE nibrun.subscriptions SET ends_at = ${new Date()} WHERE owner_id = ${ownerId}`;
  expect(await service.get({ ownerId })).toMatchObject({
    billing: free,
    limits: { apps: 3, awake: 3 },
  });
  await sql`UPDATE nibrun.subscriptions SET ends_at = NULL, current_period_end = ${new Date()} WHERE owner_id = ${ownerId}`;
  expect((await service.get({ ownerId })).billing).toEqual(free);
  await sql`UPDATE nibrun.subscriptions SET current_period_end = now() + interval '1 month',
    status = 'canceled' WHERE owner_id = ${ownerId}`;
  expect((await service.get({ ownerId })).billing).toEqual(free);
});
