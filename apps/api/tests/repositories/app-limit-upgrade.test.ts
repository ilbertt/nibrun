import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { SQL } from 'bun';
import { getMigrations } from '#lib/assets.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

const MIGRATION = '0107_plan_app_limits.sql';
const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;

beforeAll(async () => {
  sql = await startTestDatabase(MIGRATION);
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('dropping the legacy limit requires an exact backfill of grants and blocks', async () => {
  const migration = getMigrations().get(MIGRATION);
  if (!migration) {
    throw new Error(`Missing ${MIGRATION}`);
  }
  const ddl = await migration.text();
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    SELECT id, id, id || '@example.test', true, now(), now()
    FROM unnest(ARRAY['standard', 'legacy', 'blocked']) AS owners(id)`;
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count = 3, apps_limit_override = 3 WHERE owner_id = 'legacy'`;
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count = 0 WHERE owner_id = 'blocked'`;

  await expect(
    sql.begin(async (tx) => {
      await tx.unsafe(ddl);
    }),
  ).rejects.toMatchObject({ errno: '23514' });

  await sql`UPDATE nibrun.profiles SET apps_limit_override = quota_apps_max_count
    WHERE quota_apps_max_count <> 1 AND apps_limit_override IS NULL`;
  await sql.unsafe(ddl);
  expect([
    ...(await sql`SELECT owner_id, apps_limit_override FROM nibrun.profiles ORDER BY owner_id`),
  ]).toEqual([
    { owner_id: 'blocked', apps_limit_override: 0 },
    { owner_id: 'legacy', apps_limit_override: 3 },
    { owner_id: 'standard', apps_limit_override: null },
  ]);
});
