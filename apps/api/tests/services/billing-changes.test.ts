import { afterAll, afterEach, beforeAll, expect, mock, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import type { BillingPatch } from '#lib/api/billing.ts';
import { BadGatewayError, ConflictError } from '#lib/errors.ts';
import { AddOnsRepository } from '#repositories/add-ons.repository.ts';
import { PolarRepository } from '#repositories/polar.repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';
import { BillingChangesService } from '#services/billing-changes.service.ts';
import { SubscriptionSyncService } from '#services/subscription-sync.service.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';
import { sandbox } from '#tests/support/polar.ts';
import { mockPolar } from '#tests/support/polar-http.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
const empty = { alwaysOn: 0, memoryMib: 0 };
const buy = {
  planId: 'hobby',
  expected: { planId: 'hobby', addOns: empty },
  addOns: { alwaysOn: 1, memoryMib: 256 },
  monthlyUsd: 7,
} satisfies BillingPatch;

beforeAll(async () => {
  sql = await startTestDatabase();
}, DATABASE_START_TIMEOUT_MS);
afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);
afterEach(() => {
  mock.restore();
});

async function buyer({
  name,
  free = false,
  memoryMib,
}: {
  name: string;
  free?: boolean;
  memoryMib?: number;
}) {
  const { ownerId } = await createDeployedApp({ sql, name, hostId: TEST_HOST_ID, memoryMib });
  const typed = withTypes<Queries>(sql);
  const subscriptions = new SubscriptionsRepository(typed);
  const products = { ...sandbox.products, free: crypto.randomUUID() };
  const customerId = crypto.randomUUID();
  const initialMemory = 256;
  const row = {
    id: crypto.randomUUID(),
    customer_id: customerId,
    customer: { external_id: ownerId },
    product_id: free ? products.free : products.hobby,
    status: 'active',
    units: free ? 2 : 1,
    metadata: { nibrun_always_on: 0, nibrun_memory_mib: free ? initialMemory : 0 },
    created_at: '2026-01-01T00:00:00Z',
    current_period_end: '2099-01-01T00:00:00Z',
    ends_at: null,
    cancel_at_period_end: false,
  };
  const invoices: number[] = [];
  const payment = { result: 'paid' };
  function invoice(units: number) {
    if (payment.result === 'declined') {
      return new Response(null, { status: 402 });
    }
    invoices.push(units);
    row.units = units;
    if (payment.result === 'disconnected') {
      throw new Error('Lost provider response');
    }
    return Response.json(row);
  }
  const polar = new PolarRepository(
    mockPolar(async (request) => {
      const path = new URL(request.url).pathname;
      if (path === '/v1/benefit-grants/' || path === '/v1/subscriptions/') {
        return Response.json({
          items: path === '/v1/subscriptions/' ? [row] : [],
          pagination: { max_page: 1 },
        });
      }
      if (path !== `/v1/subscriptions/${row.id}`) {
        return new Response(null, { status: 404 });
      }
      if (request.method === 'PATCH') {
        const body = await request.json();
        if (typeof body.units === 'number') {
          return invoice(body.units);
        }
        Object.assign(row, body);
      }
      return Response.json(row);
    }),
  );
  const sync = new SubscriptionSyncService({ subscriptions, products, polar });
  async function refresh() {
    await sync.refresh({ ownerId, customerId });
  }
  await refresh();
  const service = new BillingChangesService({
    polar,
    products,
    purchases: new AddOnsRepository(typed),
  });
  return {
    ownerId,
    change(change: BillingPatch) {
      return service.patch({ ownerId, change });
    },
    products,
    capacity() {
      return subscriptions.capacity(ownerId);
    },
    snapshot() {
      return subscriptions.findByOwner({ ownerId });
    },
    refresh,
    invoices,
    payment,
    row,
  };
}

test.each(['past_due', 'paused'])(
  '%s customers must recover instead of starting another checkout',
  async (status) => {
    const user = await buyer({ name: `recover-${status.replace('_', '-')}` });
    user.row.status = status;
    await user.refresh();
    await expect(user.change({ preview: true, planId: 'pro' })).rejects.toThrow('billing portal');
    expect(user.invoices).toEqual([]);
  },
);

test('a preview preserves omitted RAM and projects capacity without changing billing', async () => {
  const user = await buyer({ name: 'preview' });
  await user.change(buy);
  const before = structuredClone(user.row);
  const snapshot = await user.snapshot();
  const projected = await user.change({ preview: true, addOns: { alwaysOn: 2 } });
  expect(projected).toMatchObject({
    planId: 'hobby',
    addOns: { memoryMib: 256, alwaysOn: 2 },
    monthlyUsd: 8,
    expected: { planId: 'hobby', addOns: buy.addOns },
    limits: { awake: 7, alwaysOn: 3, extraMemoryMib: 256 },
    checkoutRequired: false,
  });
  expect(user.row).toEqual(before);
  expect(await user.snapshot()).toEqual(snapshot);
  const baseAndTwoExtras = 3;
  expect(user.invoices).toEqual([baseAndTwoExtras]);
  await user.change({
    addOns: { alwaysOn: 2 },
    expected: { planId: 'hobby', addOns: buy.addOns },
    monthlyUsd: 8,
  });
  expect((await user.capacity()).purchased).toEqual({ alwaysOn: 2, memoryMib: 256 });
});

test('a plan change with a different mix retains the quantity and invoices the new plan', async () => {
  const user = await buyer({ name: 'upgrade' });
  await user.change(buy);
  const requested = { planId: 'pro', addOns: { alwaysOn: 0, memoryMib: 512 } } as const;
  expect(await user.change({ ...requested, preview: true })).toMatchObject({
    monthlyUsd: 17,
    limits: { awake: 15, alwaysOn: 5, extraMemoryMib: 512 },
  });
  await user.change({
    ...requested,
    expected: { planId: 'hobby', addOns: buy.addOns },
    monthlyUsd: 17,
  });
  expect(user.row).toMatchObject({
    product_id: user.products.pro,
    proration_behavior: 'invoice',
    units: 3,
  });
  expect(await user.capacity()).toMatchObject({
    billing: { planId: 'pro' },
    purchased: requested.addOns,
  });
});

test('a plan switch requiring two invoices fails before either one is made', async () => {
  const user = await buyer({ name: 'two-invoices' });
  const before = structuredClone(user.row);
  const change = { planId: 'pro', addOns: { alwaysOn: 1 } } as const;
  await expect(user.change({ ...change, preview: true })).rejects.toBeInstanceOf(ConflictError);
  await expect(
    user.change({ ...change, expected: buy.expected, monthlyUsd: 16 }),
  ).rejects.toBeInstanceOf(ConflictError);
  expect(user.row).toEqual(before);
  expect(user.invoices).toEqual([]);
});

test('concurrent confirmations invoice once and reject the stale purchase', async () => {
  const user = await buyer({ name: 'concurrent' });
  const results = await Promise.allSettled([user.change(buy), user.change(buy)]);
  expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  expect(results.find((result) => result.status === 'rejected')?.reason).toBeInstanceOf(
    ConflictError,
  );
  const baseAndTwoExtras = 3;
  expect(user.invoices).toEqual([baseAndTwoExtras]);
  expect((await user.capacity()).purchased).toEqual(buy.addOns);
});

test('a declined invoice and subsequent refresh leave the original subscription intact', async () => {
  const user = await buyer({ name: 'decline' });
  user.payment.result = 'declined';
  await expect(user.change(buy)).rejects.toBeInstanceOf(BadGatewayError);
  await user.refresh();
  expect((await user.capacity()).purchased).toEqual(empty);
});

test('reconciliation recovers an invoiced upgrade after losing the provider response', async () => {
  const user = await buyer({ name: 'recover' });
  user.payment.result = 'disconnected';
  await expect(user.change(buy)).rejects.toBeInstanceOf(BadGatewayError);
  expect((await user.capacity()).purchased).toEqual(empty);
  await user.refresh();
  expect((await user.capacity()).purchased).toEqual(buy.addOns);
});

test('switching between Free and Hobby keeps the same paid memory and quantity', async () => {
  const user = await buyer({ name: 'free-switch', free: true });
  const addOns = { alwaysOn: 0, memoryMib: 256 };
  for (const { from, to, monthlyUsd } of [
    { from: 'free', to: 'hobby', monthlyUsd: 6 },
    { from: 'hobby', to: 'free', monthlyUsd: 1 },
  ] as const) {
    const expected = { planId: from, addOns };
    expect(await user.change({ preview: true, planId: to })).toMatchObject({
      expected,
      monthlyUsd,
      cancelAtPeriodEnd: false,
      checkoutRequired: false,
    });
    await user.change({ planId: to, expected, monthlyUsd });
    expect(user.row).toMatchObject({ product_id: user.products[to], units: 2 });
    await user.refresh();
    expect(await user.capacity()).toMatchObject({ billing: { planId: to }, purchased: addOns });
  }
  expect(user.invoices).toEqual([]);
});

test('switching to Free with extras cannot bypass the active app limit', async () => {
  const user = await buyer({ name: 'free-limit' });
  await user.change(buy);
  const other = await createDeployedApp({ sql, name: 'free-limit-other', hostId: TEST_HOST_ID });
  await sql`UPDATE nibrun.apps SET owner_id = ${user.ownerId} WHERE id = ${other.appId}`;
  const expected = { planId: 'hobby', addOns: buy.addOns } as const;
  await expect(user.change({ preview: true, planId: 'free' })).rejects.toBeInstanceOf(
    ConflictError,
  );
  await expect(user.change({ planId: 'free', expected, monthlyUsd: 2 })).rejects.toBeInstanceOf(
    ConflictError,
  );
  expect(user.row.product_id).toBe(user.products.hobby);
});

test('removing the final Free add-on cancels at renewal without dropping paid time', async () => {
  const user = await buyer({ name: 'cancel', free: true });
  const expected = { alwaysOn: 0, memoryMib: 256 };
  expect(await user.change({ preview: true, addOns: empty })).toMatchObject({
    cancelAtPeriodEnd: true,
    checkoutRequired: false,
    monthlyUsd: 0,
  });
  await user.change({
    planId: 'free',
    expected: { planId: 'free', addOns: expected },
    addOns: empty,
    monthlyUsd: 0,
  });
  expect(await user.capacity()).toMatchObject({
    billing: { planId: 'free', subscription: { cancelAtPeriodEnd: true } },
    purchased: expected,
  });
  expect(user.invoices).toEqual([]);
});

test('a reduction cannot discard memory pinned to a deployment', async () => {
  const user = await buyer({ name: 'pinned', free: true, memoryMib: 512 });
  await expect(user.change({ preview: true, addOns: empty })).rejects.toBeInstanceOf(ConflictError);
  await expect(
    user.change({
      planId: 'free',
      expected: { planId: 'free', addOns: { alwaysOn: 0, memoryMib: 256 } },
      addOns: empty,
      monthlyUsd: 0,
    }),
  ).rejects.toBeInstanceOf(ConflictError);
  expect(user.row.cancel_at_period_end).toBe(false);
});

test('a price mismatch or foreign subscription fails before any charge', async () => {
  const user = await buyer({ name: 'foreign' });
  await expect(user.change({ ...buy, monthlyUsd: 5 })).rejects.toBeInstanceOf(ConflictError);
  user.row.customer_id = crypto.randomUUID();
  await expect(user.change(buy)).rejects.toBeInstanceOf(BadGatewayError);
  expect(user.invoices).toEqual([]);
});
