import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { AppIdSchema } from '@repo/protocol';
import { Value } from '@sinclair/typebox/value';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { OperationClient } from '#lib/operation-client.ts';
import { ActivationRepository } from '#repositories/activation.repository.ts';
import { PlanGrantsRepository } from '#repositories/plan-grants.repository.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';
import { subscribe } from '#tests/support/subscription.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let activation: ActivationRepository;
let grants: PlanGrantsRepository;
const client = OperationClient.Dashboard;

beforeAll(async () => {
  sql = await startTestDatabase();
  const typed = withTypes<Queries>(sql);
  activation = new ActivationRepository(typed);
  grants = new PlanGrantsRepository(typed);
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('one slot survives concurrent requests, repeated writes and suspension, and can be reassigned', async () => {
  const { ownerId, appId } = await createDeployedApp({ sql, hostId: TEST_HOST_ID, name: 'first' });
  const [row] = await sql`INSERT INTO nibrun.apps (owner_id, name, slug)
    VALUES (${ownerId}, 'second', 'second') RETURNING id`;
  const secondId = Value.Parse(AppIdSchema, row.id);
  await subscribe({ sql, ownerId, plan: 'hobby' });
  const requests = [appId, secondId].map((id) =>
    activation.change({ ownerId, appId: id, client, activation: 'always' }),
  );
  expect((await Promise.all(requests)).sort()).toEqual(['accepted', 'full']);
  const [reserved] = await grants.allocations({ ownerId });
  if (!reserved) {
    throw new Error('Missing allocation');
  }
  const held = { ownerId, appId: reserved.id, client };
  const other = { ...held, appId: reserved.id === appId ? secondId : appId };
  await sql`UPDATE nibrun.apps SET state = 'suspended' WHERE id = ${held.appId}`;
  expect(await activation.change({ ...held, activation: 'always' })).toBe('accepted');
  expect(await activation.change({ ...other, activation: 'always' })).toBe('full');
  expect(await activation.change({ ...held, activation: 'on-request' })).toBe('accepted');
  expect(await activation.change({ ...other, activation: 'always' })).toBe('accepted');
  expect(await grants.allocations({ ownerId })).toEqual([{ id: other.appId }]);
  const [app] = await sql`SELECT state, activation FROM nibrun.apps WHERE id = ${held.appId}`;
  expect(app).toEqual({ state: 'suspended', activation: 'on-request' });
  const edits =
    await sql`SELECT client FROM nibrun.operations WHERE app_id = ${held.appId} AND action = 'app.updated'`;
  expect(edits).toEqual([{ client }, { client }]);
});

test('free owners cannot spend slots, modify foreign or deleting apps, or revoke operator grants', async () => {
  const { ownerId, appId } = await createDeployedApp({ sql, hostId: TEST_HOST_ID, name: 'free' });
  const other = await createDeployedApp({ sql, hostId: TEST_HOST_ID, name: 'other' });
  const request = { ownerId, appId, client, activation: 'always' } as const;
  expect(await activation.change(request)).toBe('full');
  expect(await activation.change({ ...request, ownerId: other.ownerId })).toBe('missing');
  await sql`UPDATE nibrun.apps SET activation = 'always' WHERE id = ${appId}`;
  expect(await activation.change({ ...request, activation: 'on-request' })).toBe('manual');
  await subscribe({ sql, ownerId, plan: 'hobby' });
  expect(await activation.change(request)).toBe('accepted');
  expect(await grants.allocations({ ownerId })).toEqual([]);
  await sql`UPDATE nibrun.apps SET state = 'deleting' WHERE id = ${appId}`;
  expect(await activation.change(request)).toBe('deleting');
});
