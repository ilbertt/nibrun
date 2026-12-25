import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { SQL } from 'bun';
import { getMigrations } from '#lib/assets.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

const MIGRATION = '0105_polar_app_limits.sql';
const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;

beforeAll(async () => {
  sql = await startTestDatabase(MIGRATION);
}, DATABASE_START_TIMEOUT_MS);
afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('only the manual preflight flags a legacy zero; DDL does not gate on account data', async () => {
  await sql`INSERT INTO auth."user" (id,name,email,"emailVerified","createdAt","updatedAt")
    VALUES ('blocked', 'Blocked', 'blocked@example.test', true, now(), now())`;
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count = 0 WHERE owner_id = 'blocked'`;
  const check = Bun.file(`${import.meta.dir}/../../scripts/preflight/${MIGRATION}`);
  expect([...(await sql.unsafe(await check.text()))]).toEqual([
    { owner_id: 'blocked', reason: 'blocked' },
  ]);
  expect([
    ...(await sql`SELECT apps_allowed, apps_left FROM nibrun.app_quotas WHERE owner_id = 'blocked'`),
  ]).toEqual([{ apps_allowed: 0, apps_left: 0 }]);
  const migration = getMigrations().get(MIGRATION);
  if (!migration) {
    throw new Error(`Missing ${MIGRATION}`);
  }
  await sql.begin(async (tx) => {
    await tx.unsafe(await migration.text());
  });
  expect([...(await sql`SELECT owner_id FROM nibrun.profiles WHERE owner_id='blocked'`)]).toEqual([
    { owner_id: 'blocked' },
  ]);
});
