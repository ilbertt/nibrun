import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { Value } from '@sinclair/typebox/value';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { AppNameSchema } from '#lib/api/app.ts';
import { AlwaysOnLimitReachedError } from '#lib/app-quota.ts';
import { ConflictError } from '#lib/errors.ts';
import { OperationClient } from '#lib/operation-client.ts';
import { AccountRepository } from '#repositories/account.repository.ts';
import { AppsRepository } from '#repositories/apps.repository.ts';
import { grant } from '#tests/support/benefits.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';
import { subscribe } from '#tests/support/subscription.ts';

const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;
let apps: AppsRepository;
let account: AccountRepository;
const client = OperationClient.Dashboard;
const always = { name: undefined, activation: 'always' } as const;
const onRequest = { name: undefined, activation: 'on-request' } as const;

beforeAll(async () => {
  sql = await startTestDatabase();
  const typed = withTypes<Queries>(sql);
  apps = new AppsRepository(typed);
  account = new AccountRepository(typed);
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('one slot survives concurrent requests, repeated writes and suspension, and can be reassigned', async () => {
  const { ownerId, appId } = await createDeployedApp({ sql, hostId: TEST_HOST_ID, name: 'first' });
  const { appId: secondId } = await createDeployedApp({
    sql,
    hostId: TEST_HOST_ID,
    name: 'second',
  });
  await sql`UPDATE nibrun.apps SET owner_id=${ownerId} WHERE id=${secondId}`;
  await subscribe({ sql, ownerId, plan: 'hobby' });
  const requests = [appId, secondId].map((id) =>
    apps.update({ ownerId, appId: id, client, patch: always }),
  );
  const outcomes = await Promise.allSettled(requests);
  expect(outcomes.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(outcomes.find((result) => result.status === 'rejected')?.reason).toBeInstanceOf(
    ConflictError,
  );
  const [reserved] = await account.allocations({ ownerId });
  if (!reserved) {
    throw new Error('Missing allocation');
  }
  const held = { ownerId, appId: reserved.id, client };
  const other = { ...held, appId: reserved.id === appId ? secondId : appId };
  await sql`UPDATE nibrun.apps SET state = 'suspended' WHERE id = ${held.appId}`;
  const current = await apps.findById(held);
  expect(await apps.update({ ...held, patch: always })).toEqual(current);
  await expect(apps.update({ ...other, patch: always })).rejects.toBeInstanceOf(ConflictError);
  expect(await apps.update({ ...held, patch: onRequest })).toMatchObject({
    activation: 'on-request',
    config_id: current?.config_id,
  });
  expect(await apps.update({ ...other, patch: always })).toMatchObject({ activation: 'always' });
  expect((await account.allocations({ ownerId })).map(({ id }) => id)).toEqual([other.appId]);
  const [app] = await sql`SELECT state, activation FROM nibrun.apps WHERE id = ${held.appId}`;
  expect(app).toEqual({ state: 'suspended', activation: 'on-request' });
  const edits =
    await sql`SELECT client FROM nibrun.operations WHERE app_id = ${held.appId} AND action = 'app.updated'`;
  expect(edits).toEqual([{ client }, { client }]);
});

test('Free owners can use and release a Polar slot but cannot modify foreign or deleting apps', async () => {
  const { ownerId, appId } = await createDeployedApp({ sql, hostId: TEST_HOST_ID, name: 'free' });
  const other = await createDeployedApp({ sql, hostId: TEST_HOST_ID, name: 'other' });
  const request = { ownerId, appId, client, patch: always };
  await expect(apps.update(request)).rejects.toBeInstanceOf(AlwaysOnLimitReachedError);
  expect(await apps.update({ ...request, ownerId: other.ownerId })).toBeNull();
  await grant({ sql, ownerId, benefits: { extra_always_on: 1 } });
  expect(await apps.update(request)).toMatchObject({ activation: 'always' });
  expect(await apps.update({ ...request, patch: onRequest })).toMatchObject({
    activation: 'on-request',
  });
  expect(await account.allocations({ ownerId })).toEqual([]);
  await sql`UPDATE nibrun.apps SET state = 'deleting' WHERE id = ${appId}`;
  await expect(apps.update(request)).rejects.toBeInstanceOf(ConflictError);
});

test('one patch changes activation, name and config atomically and records a single edit', async () => {
  const { ownerId, appId } = await createDeployedApp({ sql, hostId: TEST_HOST_ID, name: 'mixed' });
  const target = { ownerId, appId, client };
  const original = await apps.findById(target);
  const patch = { ...always, name: Value.Parse(AppNameSchema, 'renamed'), args: ['serve'] };
  await expect(apps.update({ ...target, patch })).rejects.toBeInstanceOf(ConflictError);
  expect(await apps.findById(target)).toEqual(original);
  await grant({ sql, ownerId, benefits: { extra_always_on: 1 } });
  const changed = await apps.update({ ...target, patch });
  expect(changed).toMatchObject({
    activation: 'always',
    name: 'renamed',
    args: ['serve'],
    slug: 'mixed',
  });
  expect(changed?.config_id).not.toEqual(original?.config_id);
  expect(
    await sql`SELECT client FROM nibrun.operations WHERE app_id=${appId} AND action='app.updated'`,
  ).toEqual([{ client }]);
});
