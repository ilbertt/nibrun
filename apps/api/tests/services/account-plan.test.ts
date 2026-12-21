import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { PlanGrantsRepository } from '#repositories/plan-grants.repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';
import { AccountPlanService } from '#services/account-plan.service.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let service: AccountPlanService;

beforeAll(async () => {
  sql = await startTestDatabase();
  const typed = withTypes<Queries>(sql);
  service = new AccountPlanService({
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
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count = 8, feature_custom_buckets_allowed = true
    WHERE owner_id = ${ownerId}`;
  await sql`UPDATE nibrun.apps SET activation = 'always', quota_custom_domains_max_count = 2 WHERE id = ${appId}`;
  expect(await service.get({ ownerId })).toEqual({
    planId: 'free',
    appLimit: 8,
    awakeLimit: 1,
    includedAlwaysOn: 0,
    customDomains: false,
    customBuckets: true,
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
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count = 3 WHERE owner_id = ${ownerId}`;
  await sql`INSERT INTO nibrun.subscriptions
    (owner_id, polar_customer_id, polar_subscription_id, plan_id, status, units,
     current_period_end, cancel_at_period_end, ends_at, observed_at)
    VALUES (${ownerId}, gen_random_uuid(), gen_random_uuid(), 'pro', 'active', 2,
            now() + interval '1 month', true, now() + interval '1 month', now())`;
  expect(await service.get({ ownerId })).toMatchObject({
    planId: 'pro',
    appLimit: null,
    awakeLimit: 15,
    includedAlwaysOn: 5,
    customDomains: true,
  });
  await sql`UPDATE nibrun.subscriptions SET ends_at = now() WHERE owner_id = ${ownerId}`;
  expect(await service.get({ ownerId })).toMatchObject({ planId: 'free', appLimit: 3 });
  await sql`UPDATE nibrun.subscriptions SET ends_at = NULL, current_period_end = now() WHERE owner_id = ${ownerId}`;
  expect((await service.get({ ownerId })).planId).toBe('free');
  await sql`UPDATE nibrun.subscriptions SET current_period_end = now() + interval '1 month',
    status = 'canceled' WHERE owner_id = ${ownerId}`;
  expect((await service.get({ ownerId })).planId).toBe('free');
});
