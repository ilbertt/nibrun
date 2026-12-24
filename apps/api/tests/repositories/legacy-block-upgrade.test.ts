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

test('a legacy zero remains blocked until cutover', async () => {
  await sql`INSERT INTO auth."user" (id,name,email,"emailVerified","createdAt","updatedAt")
    VALUES ('blocked', 'Blocked', 'blocked@example.test', true, now(), now())`;
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count = 0 WHERE owner_id = 'blocked'`;
  const migration = getMigrations().get(MIGRATION);
  if (!migration) {
    throw new Error(`Missing ${MIGRATION}`);
  }
  await expect(
    sql.begin(async (tx) => {
      await tx.unsafe(await migration.text());
    }),
  ).rejects.toThrow('Resolve legacy app blocks');
  expect([
    ...(await sql`SELECT apps_allowed, apps_left FROM nibrun.app_quotas WHERE owner_id = 'blocked'`),
  ]).toEqual([{ apps_allowed: 0, apps_left: 0 }]);
});
