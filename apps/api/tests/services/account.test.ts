import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { PlanGrantsRepository } from '#repositories/plan-grants.repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';
import { AccountService } from '#services/account.service.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';
import { subscribe } from '#tests/support/subscription.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let service: AccountService;

beforeAll(async () => {
  sql = await startTestDatabase();
  const typed = withTypes<Queries>(sql);
  service = new AccountService({
    grants: new PlanGrantsRepository(typed),
    subscriptions: new SubscriptionsRepository(typed),
  });
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('operator grants stay scoped to the live app, not the whole account or other owners', async () => {
  const { ownerId, appId } = await createDeployedApp({
    sql,
    name: 'granted',
    hostId: TEST_HOST_ID,
  });
  const other = await createDeployedApp({ sql, name: 'other', hostId: TEST_HOST_ID });
  await sql`UPDATE nibrun.profiles SET apps_limit_override = 8, feature_custom_buckets_allowed = true
    WHERE owner_id = ${ownerId}`;
  await sql`UPDATE nibrun.apps SET activation = 'always', quota_custom_domains_max_count = 2 WHERE id = ${appId}`;
  expect(await service.get({ ownerId })).toEqual({
    billing: { planId: 'free', subscription: null },
    limits: { apps: 8, awake: 1, alwaysOn: 0 },
    features: { customDomains: false, customBuckets: true },
    alwaysOnAppIds: [],
    appGrants: [{ appId, alwaysOn: true, customDomainLimit: 2, memoryMib: 256 }],
  });
  expect((await service.get({ ownerId: other.ownerId })).appGrants).toEqual([]);
  await sql`UPDATE nibrun.apps SET state = 'deleted' WHERE id = ${appId}`;
  expect((await service.get({ ownerId })).appGrants).toEqual([]);
});

test('extra memory alone is an app grant and does not create an always-on slot', async () => {
  const { ownerId, appId } = await createDeployedApp({
    sql,
    name: 'memory',
    hostId: TEST_HOST_ID,
    memoryMib: 512,
  });
  expect((await service.get({ ownerId })).appGrants).toEqual([
    { appId, alwaysOn: false, customDomainLimit: 0, memoryMib: 512 },
  ]);
});

test('a scheduled cancellation keeps paid access until the earlier of the period or access end', async () => {
  const { ownerId } = await createDeployedApp({ sql, name: 'paid', hostId: TEST_HOST_ID });
  await sql`UPDATE nibrun.profiles SET apps_limit_override = 3 WHERE owner_id = ${ownerId}`;
  const periodEnd = new Date();
  periodEnd.setUTCDate(periodEnd.getUTCDate() + 1);
  await sql`INSERT INTO nibrun.subscriptions
    (owner_id, polar_customer_id, polar_subscription_id, plan_id, status,
     current_period_end, cancel_at_period_end, ends_at, observed_at)
    VALUES (${ownerId}, gen_random_uuid(), gen_random_uuid(), 'pro', 'active',
            ${periodEnd}, true, now() + interval '1 hour', now())`;
  expect(await service.get({ ownerId })).toEqual({
    billing: {
      planId: 'pro',
      subscription: {
        status: 'active',
        currentPeriodEnd: periodEnd.toISOString(),
        cancelAtPeriodEnd: true,
      },
    },
    limits: { apps: null, awake: 15, alwaysOn: 5 },
    features: { customDomains: true, customBuckets: false },
    alwaysOnAppIds: [],
    appGrants: [],
  });
  const free = { planId: 'free', subscription: null } as const;
  await sql`UPDATE nibrun.subscriptions SET ends_at = ${new Date()} WHERE owner_id = ${ownerId}`;
  expect(await service.get({ ownerId })).toMatchObject({ billing: free, limits: { apps: 3 } });
  await sql`UPDATE nibrun.subscriptions SET ends_at = NULL, current_period_end = ${new Date()} WHERE owner_id = ${ownerId}`;
  expect((await service.get({ ownerId })).billing).toEqual(free);
  await sql`UPDATE nibrun.subscriptions SET current_period_end = now() + interval '1 month',
    status = 'canceled' WHERE owner_id = ${ownerId}`;
  expect((await service.get({ ownerId })).billing).toEqual(free);
});

test('a suspended allocation consumes a slot without converting its separate memory grant', async () => {
  const { ownerId, appId } = await createDeployedApp({
    sql,
    name: 'reserved',
    hostId: TEST_HOST_ID,
    memoryMib: 512,
  });
  await subscribe({ sql, ownerId, plan: 'hobby' });
  await expect(
    sql`UPDATE nibrun.apps SET plan_always_on_since = now() WHERE id = ${appId}`.execute(),
  ).rejects.toMatchObject({ errno: '23514' });
  await sql`UPDATE nibrun.apps SET activation = 'always', plan_always_on_since = now(), state = 'suspended'
    WHERE id = ${appId}`;
  expect(await service.get({ ownerId })).toMatchObject({
    alwaysOnAppIds: [appId],
    appGrants: [{ appId, alwaysOn: false, memoryMib: 512, customDomainLimit: 0 }],
  });
  const other = await createDeployedApp({ sql, name: 'unrelated', hostId: TEST_HOST_ID });
  expect((await service.get({ ownerId: other.ownerId })).alwaysOnAppIds).toEqual([]);
  await sql`UPDATE nibrun.apps SET state = 'deleting' WHERE id = ${appId}`;
  expect((await service.get({ ownerId })).alwaysOnAppIds).toEqual([]);
});
