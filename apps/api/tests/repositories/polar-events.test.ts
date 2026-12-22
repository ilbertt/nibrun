import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { PolarWebhook } from '#lib/polar/webhook.ts';
import { BillingOwnersRepository } from '#repositories/billing-owners.repository.ts';
import { PolarEventsRepository } from '#repositories/polar-events.repository.ts';
import { PolarWebhooksService } from '#services/polar-webhooks.service.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { sandbox, signedHeaders } from '#tests/support/polar.ts';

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

test('concurrent signed deliveries persist one pending refresh without customer details', async () => {
  const typed = withTypes<Queries>(sql);
  const service = new PolarWebhooksService({
    webhook: new PolarWebhook(sandbox.webhookSecret),
    owners: new BillingOwnersRepository(typed),
    events: new PolarEventsRepository(typed),
  });
  const customerId = crypto.randomUUID();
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
    processed_at: null,
  });
  expect(JSON.stringify(rows)).not.toContain('private@example.test');
});
