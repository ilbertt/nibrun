import { afterAll, afterEach, beforeAll, expect, mock, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { Value } from '@sinclair/typebox/value';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { BadGatewayError } from '#lib/errors.ts';
import { PolarWebhook } from '#lib/polar/webhook.ts';
import { BillingOwnersRepository } from '#repositories/billing-owners.repository.ts';
import { PolarRepository } from '#repositories/polar.repository.ts';
import { PolarEventsRepository } from '#repositories/polar-events.repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';
import { PolarWebhooksService } from '#services/polar-webhooks.service.ts';
import { SubscriptionSyncService } from '#services/subscription-sync.service.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { sandbox, signedHeaders } from '#tests/support/polar.ts';
import { mockPolar } from '#tests/support/polar-http.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;

afterEach(() => {
  mock.restore();
});

beforeAll(async () => {
  sql = await startTestDatabase();
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES ('owner', 'Owner', 'owner@example.test', true, now(), now())`;
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('Free counts its zero-dollar base before granting paid extras and removes them on revocation', async () => {
  const ownerId = Value.Parse(OwnerIdSchema, 'purchased');
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES (${ownerId}, 'Buyer', 'buyer@example.test', true, now(), now())`;
  const customerId = crypto.randomUUID();
  const free = crypto.randomUUID();
  const row = {
    id: crypto.randomUUID(),
    customer_id: customerId,
    customer: { external_id: ownerId },
    product_id: free,
    status: 'active',
    units: 2,
    metadata: { nibrun_always_on: 1, nibrun_memory_mib: 256 },
    created_at: '2026-01-01T00:00:00Z',
    current_period_end: '2099-01-01T00:00:00Z',
    ends_at: null,
    cancel_at_period_end: false,
  };
  const subscriptions = new SubscriptionsRepository(withTypes<Queries>(sql));
  const polar = new PolarRepository(
    mockPolar((request) => {
      const items = new URL(request.url).pathname === '/v1/subscriptions/' ? [row] : [];
      return Promise.resolve(Response.json({ items, pagination: { max_page: 1 } }));
    }),
  );
  const sync = new SubscriptionSyncService({
    polar,
    subscriptions,
    products: { ...sandbox.products, free },
  });
  const target = { ownerId, customerId };
  await expect(sync.refresh(target)).rejects.toBeInstanceOf(BadGatewayError);
  expect(await subscriptions.findByOwner({ ownerId })).toBeNull();
  const baseAndTwoExtras = 3;
  row.units = baseAndTwoExtras;
  await sync.refresh(target);
  const initial = { apps: 1, alwaysOn: 1, extraMemoryMib: 256, customDomains: 0 };
  expect(await subscriptions.plan(ownerId)).toMatchObject(initial);
  const upgrade = { memoryMib: 512, units: 4 };
  row.metadata.nibrun_memory_mib = upgrade.memoryMib;
  await sync.refresh(target);
  expect(await subscriptions.plan(ownerId)).toMatchObject(initial);
  row.units = upgrade.units;
  await sync.refresh(target);
  expect(await subscriptions.plan(ownerId)).toMatchObject({ ...initial, extraMemoryMib: 512 });
  row.status = 'canceled';
  await sync.refresh(target);
  expect(await subscriptions.plan(ownerId)).toMatchObject({ alwaysOn: 0, extraMemoryMib: 0 });
});

test('concurrent signed deliveries persist one authoritative refresh without customer details', async () => {
  const typed = withTypes<Queries>(sql);
  const customerId = crypto.randomUUID();
  const reads: string[] = [];
  const polar = new PolarRepository(
    mockPolar((request) => {
      if (new URL(request.url).pathname === '/v1/benefit-grants/') {
        return Promise.resolve(Response.json({ items: [], pagination: { max_page: 0 } }));
      }
      const query = new URL(request.url).searchParams;
      reads.push(query.get('external_customer_id') ?? '');
      const active = query.get('page') === '2';
      return Promise.resolve(
        Response.json({
          pagination: { max_page: 2 },
          items: [
            {
              id: crypto.randomUUID(),
              customer_id: customerId,
              customer: { external_id: 'owner' },
              product_id: active ? sandbox.products.pro : sandbox.products.hobby,
              status: active ? 'active' : 'canceled',
              created_at: active ? '2026-01-01T00:00:00Z' : '2026-02-01T00:00:00Z',
              current_period_end: '2099-01-01T00:00:00Z',
              ends_at: null,
              cancel_at_period_end: false,
            },
          ],
        }),
      );
    }),
  );
  const service = new PolarWebhooksService({
    sync: new SubscriptionSyncService({
      polar,
      subscriptions: new SubscriptionsRepository(typed),
      products: sandbox.products,
    }),
    webhook: new PolarWebhook(sandbox.webhookSecret),
    owners: new BillingOwnersRepository(typed),
    events: new PolarEventsRepository(typed),
  });
  const body = JSON.stringify({
    type: 'subscription.updated',
    data: {
      customer_id: customerId,
      customer: { external_id: 'owner', email: 'private@example.test' },
    },
  });
  const headers = signedHeaders({ body });
  const request = new Request('https://example.test/', { method: 'POST', headers, body });
  await Promise.all([service.receive(request.clone()), service.receive(request)]);
  const rows = await sql`SELECT * FROM nibrun.polar_events`;
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    delivery_id: headers['webhook-id'],
    customer_id: customerId,
    owner_id: 'owner',
    processed_at: expect.any(Date),
  });
  expect(JSON.stringify(rows)).not.toContain('private@example.test');
  expect(reads).toEqual(['owner', 'owner']);
  const [snapshot] =
    await sql`SELECT plan_id, status FROM nibrun.subscriptions WHERE owner_id = 'owner'`;
  expect(snapshot).toEqual({ plan_id: 'pro', status: 'active' });
  const events = new PolarEventsRepository(typed);
  const ownerId = await new BillingOwnersRepository(typed).resolve({
    externalId: 'owner',
    customerId,
  });
  if (!ownerId) {
    throw new Error('Missing billing owner');
  }
  const before = await events.cutoff();
  const late = { deliveryId: 'late', ownerId, customerId, eventType: 'subscription.updated' };
  await events.record(late);
  await events.completeThrough({ ownerId, customerId, before });
  const [delivery] =
    await sql`SELECT processed_at FROM nibrun.polar_events WHERE delivery_id = 'late'`;
  expect(delivery.processed_at).toBeNull();
  await events.complete(late);
});

test('a later canceled checkout cannot hide an overdue subscription or its recovery', async () => {
  const typed = withTypes<Queries>(sql);
  const ownerId = Value.Parse(OwnerIdSchema, 'recovering');
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES (${ownerId}, 'Recovering', 'recovering@example.test', true, now(), now())`;
  const customerId = crypto.randomUUID();
  const renewal = {
    id: crypto.randomUUID(),
    customer_id: customerId,
    customer: { external_id: ownerId },
    product_id: sandbox.products.hobby,
    status: 'past_due',
    created_at: '2026-01-01T00:00:00Z',
    current_period_end: '2099-01-01T00:00:00Z',
    ends_at: null,
    cancel_at_period_end: false,
  };
  const canceled = {
    ...renewal,
    id: crypto.randomUUID(),
    status: 'canceled',
    created_at: '2026-02-01T00:00:00Z',
  };
  const polar = new PolarRepository(
    mockPolar((request) => {
      const items =
        new URL(request.url).pathname === '/v1/subscriptions/' ? [renewal, canceled] : [];
      return Promise.resolve(Response.json({ items, pagination: { max_page: 1 } }));
    }),
  );
  const subscriptions = new SubscriptionsRepository(typed);
  const events = new PolarEventsRepository(typed);
  const service = new PolarWebhooksService({
    sync: new SubscriptionSyncService({ polar, subscriptions, products: sandbox.products }),
    webhook: new PolarWebhook(sandbox.webhookSecret),
    owners: new BillingOwnersRepository(typed),
    events,
  });
  async function deliver(type: string) {
    const body = JSON.stringify({ type, data: renewal });
    await service.receive(
      new Request('https://example.test/', {
        method: 'POST',
        headers: signedHeaders({ body }),
        body,
      }),
    );
  }
  await deliver('subscription.past_due');
  expect(await subscriptions.capacity(ownerId)).toMatchObject({
    billing: { planId: 'free', subscription: null },
    recoveryStatus: 'past_due',
  });
  expect(await events.health()).toMatchObject({ past_due: 1, pending: 0 });
  renewal.status = 'active';
  await deliver('subscription.active');
  expect(await subscriptions.capacity(ownerId)).toMatchObject({
    billing: { planId: 'hobby', subscription: { status: 'active' } },
    recoveryStatus: null,
  });
  expect(await events.health()).toMatchObject({ past_due: 0, pending: 0 });
});

test('a complete scan recovers a failed delivery and discovers missed subscriptions', async () => {
  const typed = withTypes<Queries>(sql);
  const owners = new BillingOwnersRepository(typed);
  const events = new PolarEventsRepository(typed);
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES ('retry', 'Retry', 'retry@example.test', true, now(), now()),
           ('missed', 'Missed', 'missed@example.test', true, now(), now())`;
  const retry = crypto.randomUUID();
  let offline = true;
  const items = ['retry', 'missed', 'unknown'].map((externalId) => ({
    id: crypto.randomUUID(),
    customer_id: externalId === 'retry' ? retry : crypto.randomUUID(),
    customer: { external_id: externalId },
    product_id: sandbox.products.hobby,
    status: 'trialing',
    created_at: '2026-02-01T00:00:00Z',
    current_period_end: '2099-01-01T00:00:00Z',
    ends_at: null,
    cancel_at_period_end: false,
  }));
  const polar = new PolarRepository(
    mockPolar((request) => {
      if (new URL(request.url).pathname === '/v1/benefit-grants/') {
        return Promise.resolve(Response.json({ items: [], pagination: { max_page: 0 } }));
      }
      const target = new URL(request.url).searchParams.get('external_customer_id');
      if (target && offline) {
        return Promise.reject(new Error('offline'));
      }
      const page = items.filter(({ customer }) =>
        target ? customer.external_id === target : customer.external_id !== 'retry',
      );
      return Promise.resolve(Response.json({ items: page, pagination: { max_page: 1 } }));
    }),
  );
  const sync = new SubscriptionSyncService({
    polar,
    subscriptions: new SubscriptionsRepository(typed),
    products: sandbox.products,
  });
  const service = new PolarWebhooksService({
    webhook: new PolarWebhook(sandbox.webhookSecret),
    sync,
    owners,
    events,
  });
  const body = JSON.stringify({ type: 'subscription.created', data: items[0] });
  const request = new Request('https://example.test/', {
    method: 'POST',
    headers: signedHeaders({ body }),
    body,
  });
  await expect(service.receive(request)).rejects.toBeInstanceOf(BadGatewayError);
  function outstanding() {
    return sql`SELECT owner_id FROM nibrun.polar_events WHERE processed_at IS NULL`;
  }
  expect(await outstanding()).toEqual([{ owner_id: 'retry' }]);
  expect(await events.health()).toMatchObject({ pending: 1 });
  expect(await sync.reconcile({ owners, events })).toBeGreaterThan(0);
  expect(await events.pending(await events.cutoff())).toHaveLength(1);
  offline = false;
  expect(await sync.reconcile({ owners, events })).toBe(0);
  expect(await events.health()).toMatchObject({ pending: 0, oldest_seconds: 0 });
  expect(await outstanding()).toEqual([]);
  expect(
    await sql`SELECT owner_id FROM nibrun.subscriptions WHERE status = 'trialing' ORDER BY owner_id`,
  ).toEqual([{ owner_id: 'missed' }, { owner_id: 'retry' }]);
});
