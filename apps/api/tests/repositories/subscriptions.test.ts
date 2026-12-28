import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { Value } from '@sinclair/typebox/value';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import {
  type SubscriptionSnapshot,
  SubscriptionsRepository,
} from '#repositories/subscriptions.repository.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let repo: SubscriptionsRepository;
const ownerId = Value.Parse(OwnerIdSchema, 'owner');
const other = Value.Parse(OwnerIdSchema, 'other');

beforeAll(async () => {
  sql = await startTestDatabase();
  repo = new SubscriptionsRepository(withTypes<Queries>(sql));
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES (${ownerId}, 'Owner', 'owner@example.test', true, now(), now()),
           (${other}, 'Other', 'other@example.test', true, now(), now())`;
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('only newer observations of the same customer replace an owner’s subscription', async () => {
  const snapshot: SubscriptionSnapshot = {
    polar_customer_id: crypto.randomUUID(),
    polar_subscription_id: crypto.randomUUID(),
    plan_id: 'hobby',
    purchased_always_on: 1,
    purchased_memory_mib: 256,
    status: 'active',
    current_period_end: new Date('2027-02-01Z'),
    cancel_at_period_end: false,
    ends_at: null,
    observed_at: new Date('2027-01-01Z'),
  };
  expect(await repo.findByOwner({ ownerId })).toBeNull();
  expect(await repo.save({ ownerId, snapshot })).toBe(true);
  expect(await repo.findByOwner({ ownerId })).toEqual(snapshot);
  expect(await repo.findByOwner({ ownerId: other })).toBeNull();
  for (const change of [
    { polar_customer_id: crypto.randomUUID() },
    { polar_subscription_id: crypto.randomUUID() },
  ]) {
    await expect(
      repo.save({ ownerId: other, snapshot: { ...snapshot, ...change } }),
    ).rejects.toMatchObject({ errno: '23505' });
  }

  const newer: SubscriptionSnapshot = {
    ...snapshot,
    polar_subscription_id: crypto.randomUUID(),
    plan_id: 'pro',
    purchased_always_on: 0,
    purchased_memory_mib: 512,
    status: 'past_due',
    current_period_end: new Date('2027-03-01Z'),
    cancel_at_period_end: true,
    ends_at: new Date('2027-03-01Z'),
    observed_at: new Date('2027-02-01Z'),
  };
  expect(await repo.save({ ownerId, snapshot: newer })).toBe(true);
  expect(await repo.save({ ownerId, snapshot: newer })).toBe(false);
  expect(await repo.save({ ownerId, snapshot })).toBe(false);
  expect(
    await repo.save({
      ownerId,
      snapshot: {
        ...snapshot,
        polar_customer_id: crypto.randomUUID(),
        observed_at: new Date('2027-04-01Z'),
      },
    }),
  ).toBe(false);
  expect(await repo.findByOwner({ ownerId })).toEqual(newer);
});
