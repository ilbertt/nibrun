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

beforeAll(async () => {
  sql = await startTestDatabase();
}, DATABASE_START_TIMEOUT_MS);
afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);
afterEach(() => {
  mock.restore();
});

async function fixture(name: string) {
  const ownerId = Value.Parse(OwnerIdSchema, name);
  const customerId = crypto.randomUUID();
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES (${ownerId}, ${name}, ${`${name}@example.test`}, true, now(), now())`;
  const customer = { id: customerId, external_id: ownerId, type: 'individual' };
  const benefit = {
    id: crypto.randomUUID(),
    type: 'feature_flag',
    metadata: { extra_apps: 1, extra_memory_mib: 256 },
  };
  const grant = {
    id: crypto.randomUUID(),
    customer,
    customer_id: customerId,
    member_id: crypto.randomUUID(),
    benefit,
    benefit_id: benefit.id,
    is_granted: true,
    is_revoked: false,
    manually_granted_at: new Date().toISOString(),
    manually_revoked_at: null,
  };
  const active = [grant];
  const typed = withTypes<Queries>(sql);
  const owners = new BillingOwnersRepository(typed);
  const events = new PolarEventsRepository(typed);
  const subscriptions = new SubscriptionsRepository(typed);
  const polar = new PolarRepository(
    mockPolar((request) => {
      const url = new URL(request.url);
      if (url.pathname === '/v1/benefit-grants/') {
        expect(request.headers.get('polar-version')).toBe('2027-01');
        expect(request.redirect).toBe('error');
        expect(url.searchParams.get('is_granted')).toBe('true');
        return Promise.resolve(Response.json({ items: active, pagination: { max_page: 1 } }));
      }
      return Promise.resolve(Response.json({ items: [], pagination: { max_page: 0 } }));
    }),
  );
  const sync = new SubscriptionSyncService({ polar, subscriptions, products: sandbox.products });
  const service = new PolarWebhooksService({
    sync,
    owners,
    events,
    webhook: new PolarWebhook(sandbox.webhookSecret),
  });
  function deliver() {
    const body = JSON.stringify({ type: 'customer.state_changed', data: customer });
    return service.receive(
      new Request('https://example.test/', {
        method: 'POST',
        headers: signedHeaders({ body }),
        body,
      }),
    );
  }
  return {
    ownerId,
    customerId,
    active,
    grant,
    subscriptions,
    deliver,
    reconcile: () => sync.reconcile({ owners, events }),
  };
}

test('a team member grant cannot become an individual account entitlement', async () => {
  const { ownerId, grant, subscriptions, deliver } = await fixture('team');
  grant.customer.type = 'team';
  await deliver();
  expect(await subscriptions.benefits(ownerId)).toMatchObject({
    extra_apps: 0,
    extra_memory_mib: 0,
  });
});

test('a signed Free customer refresh grants capacity once and a missed revocation clears it', async () => {
  const { ownerId, active, grant, subscriptions, deliver, reconcile } = await fixture('free');
  active.push({ ...grant, id: crypto.randomUUID() });
  await deliver();
  expect(await subscriptions.findByOwner({ ownerId })).toBeNull();
  expect(await subscriptions.benefits(ownerId)).toMatchObject({
    extra_apps: 1,
    extra_memory_mib: 256,
  });
  active.length = 0;
  await reconcile();
  expect(await subscriptions.benefits(ownerId)).toMatchObject({
    extra_apps: 0,
    extra_memory_mib: 0,
  });
});

test('reconciliation discovers Free grants and rejects malformed or cross-customer replacements', async () => {
  const { ownerId, customerId, grant, subscriptions, deliver, reconcile } = await fixture('missed');
  await reconcile();
  expect(await subscriptions.benefits(ownerId)).toMatchObject({ extra_apps: 1 });
  grant.benefit.metadata.extra_apps = -1;
  await expect(deliver()).rejects.toBeInstanceOf(BadGatewayError);
  const foreignAllowance = 4;
  grant.benefit.metadata.extra_apps = foreignAllowance;
  grant.customer_id = crypto.randomUUID();
  grant.customer = { ...grant.customer, id: grant.customer_id };
  await expect(deliver()).rejects.toBeInstanceOf(BadGatewayError);
  expect(
    await subscriptions.observe({
      ownerId,
      customerId,
      snapshot: null,
      observedAt: new Date(0),
      benefits: { extra_apps: 5, extra_memory_mib: 0, extra_always_on: 0, extra_custom_domains: 0 },
    }),
  ).toBe(false);
  expect(await subscriptions.benefits(ownerId)).toMatchObject({ extra_apps: 1 });
});
