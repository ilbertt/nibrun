import { afterAll, beforeAll, expect, test } from 'bun:test';
import { FREE_PLAN, PAID_PLANS } from '@repo/global-constants';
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

function insert({ plan, units, status }: { plan: string; units: number; status: string }) {
  return sql`INSERT INTO nibrun.subscriptions
    (owner_id, polar_customer_id, polar_subscription_id, plan_id, status, units,
     current_period_end, cancel_at_period_end, observed_at)
    VALUES ('owner', gen_random_uuid(), gen_random_uuid(), ${plan}, ${status}, ${units},
            now() + interval '1 month', false, now())`.execute();
}

test('only paid plans with a known status and at least one unit can be stored', async () => {
  const valid = { plan: PAID_PLANS[0].id, units: 1, status: 'active' };
  for (const invalid of [{ plan: FREE_PLAN.id }, { units: 0 }, { status: 'unknown' }]) {
    await expect(insert({ ...valid, ...invalid })).rejects.toMatchObject({ errno: '23514' });
  }
  for (const plan of PAID_PLANS) {
    await insert({ ...valid, plan: plan.id });
    await expect(insert(valid)).rejects.toMatchObject({ errno: '23505' });
    await sql`DELETE FROM nibrun.subscriptions WHERE owner_id = 'owner'`;
  }
});
