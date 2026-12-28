import assert from 'node:assert/strict';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { revokeSubscriptions } from '@polar-sh/sdk/2026-10/services/subscriptions';
import type { PlanId } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import type { Queries } from '#db/queries.gen.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { createPolarClient, polarRequest } from '#lib/polar/client.ts';
import { polarConfig } from '#lib/polar/config.ts';
import { AddOnsRepository } from '#repositories/add-ons.repository.ts';
import { PolarRepository } from '#repositories/polar.repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';
import { BillingService } from '#services/billing.service.ts';
import { BillingChangesService } from '#services/billing-changes.service.ts';
import { SubscriptionSyncService } from '#services/subscription-sync.service.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

function sandboxSettings() {
  const config = polarConfig({
    POLAR_SERVER: 'sandbox',
    POLAR_ACCESS_TOKEN: process.env.POLAR_SANDBOX_ACCESS_TOKEN,
    POLAR_FREE_PRODUCT_ID: process.env.POLAR_SANDBOX_FREE_PRODUCT_ID,
    POLAR_HOBBY_PRODUCT_ID: process.env.POLAR_SANDBOX_HOBBY_PRODUCT_ID,
    POLAR_PRO_PRODUCT_ID: process.env.POLAR_SANDBOX_PRO_PRODUCT_ID,
    POLAR_WEBHOOK_SECRET: process.env.POLAR_SANDBOX_WEBHOOK_SECRET,
  });
  assert(config?.server === 'sandbox');
  return config;
}

async function exercise(planId: PlanId) {
  const config = sandboxSettings();
  const client = createPolarClient(config);
  const polar = new PolarRepository(client);
  const { products } = config;
  assert(products[planId], 'Configure the selected sandbox product ID.');
  const billing = new BillingService({ polar, products, returnUrl: 'http://localhost:3000/' });
  const ownerId = Value.Parse(OwnerIdSchema, `sandbox-${crypto.randomUUID()}`);
  const initial = { alwaysOn: 0, memoryMib: 256 };
  const { url } = await billing.checkout({ ownerId, planId, addOns: initial });
  assert.equal(new URL(url).hostname, 'sandbox.polar.sh');
  console.log('Complete this test checkout with a new sandbox customer:', url);
  prompt('Press Enter after payment succeeds.');
  const rows = await Array.fromAsync(polar.subscriptions(ownerId));
  assert.equal(rows.length, 1);
  const [created] = rows;
  assert(created?.customer.external_id === ownerId && created.product_id === products[planId]);
  const target = { ownerId, customerId: created.customer_id };
  const sql = await startTestDatabase();
  try {
    const typed = withTypes<Queries>(sql);
    await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      VALUES (${ownerId}, 'Sandbox', ${`${ownerId}@example.test`}, true, now(), now())`;
    const subscriptions = new SubscriptionsRepository(typed);
    const sync = new SubscriptionSyncService({ polar, products, subscriptions });
    const service = new BillingChangesService({
      polar,
      products,
      purchases: new AddOnsRepository(typed),
    });
    await sync.refresh(target);
    assert.deepEqual((await subscriptions.capacity(ownerId)).purchased, initial);
    for (const addOns of [
      { alwaysOn: 1, memoryMib: 512 },
      { alwaysOn: 0, memoryMib: 0 },
    ]) {
      const before = await subscriptions.findByOwner({ ownerId });
      const preview = await service.patch({ ownerId, change: { preview: true, addOns } });
      assert(preview && !preview.checkoutRequired);
      assert.deepEqual(await subscriptions.findByOwner({ ownerId }), before);
      const { monthlyUsd, expected } = preview;
      await service.patch({ ownerId, change: { addOns, expected, monthlyUsd } });
      await sync.refresh(target);
      const current = await subscriptions.capacity(ownerId);
      if (preview.cancelAtPeriodEnd) {
        assert.equal(current.billing.subscription?.cancelAtPeriodEnd, true);
        assert.deepEqual(current.purchased, expected.addOns);
      } else {
        assert.deepEqual(current.purchased, addOns);
      }
    }
    if (planId !== 'free') {
      await polar.cancelAtRenewal(created.id);
      await sync.refresh(target);
    }
    assert.equal(
      (await subscriptions.capacity(ownerId)).billing.subscription?.cancelAtPeriodEnd,
      true,
    );
  } finally {
    try {
      await polarRequest(() => revokeSubscriptions(client.billing)(created.id));
    } finally {
      await stopTestDatabase(sql);
    }
  }
}

const plan = process.argv[2];
assert(plan === 'free' || plan === 'hobby' || plan === 'pro', 'Choose free, hobby or pro.');
assert(process.stdin.isTTY && process.stdout.isTTY, 'Run interactively outside CI.');
await exercise(plan);
