import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { SQL } from 'bun';
import { getMigrations } from '#lib/assets.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

const MIGRATION = '0100_one_free_app.sql';
const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;

beforeAll(async () => {
  sql = await startTestDatabase(MIGRATION);
}, DATABASE_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('only new profiles receive the one-app default', async () => {
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    SELECT id, id, id || '@example.test', true, now(), now()
    FROM unnest(ARRAY['legacy', 'granted', 'blocked']) AS owners(id)`;
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count = 8 WHERE owner_id = 'granted'`;
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count = 0 WHERE owner_id = 'blocked'`;
  const migration = getMigrations().get(MIGRATION);
  if (!migration) {
    throw new Error(`Missing ${MIGRATION}`);
  }
  await sql.unsafe(await migration.text());
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES ('new', 'New', 'new@example.test', true, now(), now())`;
  expect([
    ...(await sql`SELECT owner_id, apps_allowed FROM nibrun.app_quotas ORDER BY owner_id`),
  ]).toEqual([
    { owner_id: 'blocked', apps_allowed: 0 },
    { owner_id: 'granted', apps_allowed: 8 },
    { owner_id: 'legacy', apps_allowed: 3 },
    { owner_id: 'new', apps_allowed: 1 },
  ]);
});
