import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { Value } from '@sinclair/typebox/value';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { BillingOwnersRepository } from '#repositories/billing-owners.repository.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let owners: BillingOwnersRepository;

beforeAll(async () => {
  sql = await startTestDatabase();
  owners = new BillingOwnersRepository(withTypes<Queries>(sql));
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "isAnonymous", "createdAt", "updatedAt")
    VALUES ('legacy', 'L', 'l@example.test', true, null, now(), now()),
           ('guest', 'G', 'g@example.test', false, true, now(), now())`;
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('only permanent external IDs resolve, never email, anonymous or unknown accounts', async () => {
  const customerId = crypto.randomUUID();
  for (const externalId of ['l@example.test', 'guest', 'unknown']) {
    expect(await owners.resolve({ externalId, customerId })).toBeNull();
  }
  const externalId = Value.Parse(OwnerIdSchema, 'legacy');
  expect(await owners.resolve({ externalId, customerId })).toBe(externalId);
  await sql`INSERT INTO nibrun.subscriptions
    (owner_id, polar_customer_id, polar_subscription_id, plan_id, status,
     current_period_end, cancel_at_period_end, observed_at)
    VALUES (${externalId}, ${customerId}, gen_random_uuid(), 'pro', 'active',
      now() + interval '1 month', false, now())`;
  expect(await owners.resolve({ externalId, customerId })).toBe(externalId);
  expect(await owners.resolve({ externalId, customerId: crypto.randomUUID() })).toBeNull();
});
