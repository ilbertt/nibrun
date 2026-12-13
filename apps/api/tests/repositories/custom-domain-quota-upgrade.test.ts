import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { SQL } from 'bun';
import { initializeCustomDomainQuotas } from '#db/initialize-custom-domain-quotas.ts';
import { getMigrations } from '#lib/assets.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

const MIGRATION = '0097_app_custom_domain_quota.sql';
const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;

beforeAll(async () => {
  sql = await startTestDatabase(MIGRATION);
}, DATABASE_START_TIMEOUT_MS);
afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('upgrade reserves exactly the existing custom claims per app, only once', async () => {
  await sql`INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES ('owner', 'Owner', 'owner@example.test', true, now(), now())`;
  await sql`INSERT INTO nibrun.apps (owner_id, name, slug)
    VALUES ('owner', 'first', 'first'), ('owner', 'second', 'second')`;
  await sql`INSERT INTO nibrun.app_hostnames (app_id, hostname, kind, state)
    SELECT a.id, h.hostname, h.kind, h.state FROM nibrun.apps a JOIN (VALUES
      ('first', 'first.apps.test', 'platform', 'active'),
      ('first', 'a.example.test', 'custom', 'active'),
      ('first', 'b.example.test', 'custom', 'pending'),
      ('first', 'c.example.test', 'custom', 'failed'),
      ('second', 'second.apps.test', 'platform', 'active')
    ) h(slug, hostname, kind, state) ON h.slug = a.slug`;
  const migration = getMigrations().get(MIGRATION);
  if (!migration) {
    throw new Error(`Missing ${MIGRATION}`);
  }
  await sql.unsafe(await migration.text());
  await initializeCustomDomainQuotas(sql);
  await sql`INSERT INTO nibrun.apps (owner_id, name, slug) VALUES ('owner', 'third', 'third')`;

  async function limits() {
    return [
      ...(await sql`SELECT slug, quota_custom_domains_max_count AS quota FROM nibrun.apps ORDER BY slug`),
    ];
  }
  expect(await limits()).toEqual([
    { slug: 'first', quota: 3 },
    { slug: 'second', quota: 0 },
    { slug: 'third', quota: 0 },
  ]);
  await sql`UPDATE nibrun.apps SET quota_custom_domains_max_count = 0 WHERE slug = 'first'`;
  await initializeCustomDomainQuotas(sql);
  expect((await limits())[0]).toEqual({ slug: 'first', quota: 0 });
  await expect(
    sql`UPDATE nibrun.apps SET quota_custom_domains_max_count = -1 WHERE slug = 'first'`.execute(),
  ).rejects.toMatchObject({ errno: '23514' });
});
