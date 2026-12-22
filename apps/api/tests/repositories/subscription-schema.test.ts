import { afterAll, beforeAll, expect, test } from 'bun:test';
import { PRICING_PLANS } from '@repo/global-constants';
import type { SQL } from 'bun';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;

beforeAll(async () => {
  sql = await startTestDatabase();
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES ('owner', 'Owner', 'owner@example.test', true, now(), now())`;
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

function insert({ plan, status }: { plan: string; status: string }) {
  return sql`INSERT INTO nibrun.subscriptions
    (owner_id, polar_customer_id, polar_subscription_id, plan_id, status,
     current_period_end, cancel_at_period_end, observed_at)
    VALUES ('owner', gen_random_uuid(), gen_random_uuid(), ${plan}, ${status},
            now() + interval '1 month', false, now())`.execute();
}

test('only paid plans with a known status can be stored, once per owner', async () => {
  const valid = { plan: 'hobby', status: 'active' };
  for (const invalid of [{ plan: 'free' }, { status: 'unknown' }]) {
    await expect(insert({ ...valid, ...invalid })).rejects.toMatchObject({ errno: '23514' });
  }
  for (const [plan, { monthlyUsd }] of Object.entries(PRICING_PLANS)) {
    if (monthlyUsd === 0) {
      continue;
    }
    await insert({ ...valid, plan });
    await expect(insert(valid)).rejects.toMatchObject({ errno: '23505' });
    await sql`DELETE FROM nibrun.subscriptions WHERE owner_id = 'owner'`;
  }
});
