import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { SQL } from 'bun';
import { getMigrations } from '#lib/assets.ts';
import { grant } from '#tests/support/benefits.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';

const APP_LIMITS = '0105_polar_app_limits.sql';
const MEMORY = '0106_memory_reservations.sql';
const DOMAINS = '0107_polar_domain_limits.sql';
const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;

beforeAll(async () => {
  sql = await startTestDatabase(APP_LIMITS);
}, DATABASE_START_TIMEOUT_MS);
afterAll(async () => {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

async function apply(name: string) {
  const migration = getMigrations().get(name);
  if (!migration) {
    throw new Error(`Missing ${name}`);
  }
  await sql.begin(async (tx) => {
    await tx.unsafe(await migration.text());
  });
}

test('cutover stops on uncovered grants or blocks and retains the deployment and hostname after review', async () => {
  const { ownerId, appId, deploymentId } = await createDeployedApp({
    sql,
    name: 'legacy',
    memoryMib: 512,
    hostId: TEST_HOST_ID,
  });
  await sql`UPDATE nibrun.apps SET activation='always', quota_custom_domains_max_count=1 WHERE id=${appId}`;
  await sql`INSERT INTO nibrun.app_hostnames (app_id,hostname,kind,state) VALUES (${appId},'kept.example.test','custom','active')`;
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count=0 WHERE owner_id=${ownerId}`;
  await expect(apply(APP_LIMITS)).rejects.toThrow('Resolve legacy app blocks');
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count=3 WHERE owner_id=${ownerId}`;
  await expect(apply(APP_LIMITS)).rejects.toThrow('Resolve legacy app blocks');
  await grant({ sql, ownerId, benefits: { extra_apps: 2 } });
  await expect(apply(APP_LIMITS)).rejects.toThrow('Review always-on capacity');
  const benefits = { extra_apps: 2, extra_always_on: 1 };
  await grant({ sql, ownerId, benefits });
  await apply(APP_LIMITS);
  await expect(apply(MEMORY)).rejects.toThrow('Migrate existing extra memory');
  const withMemory = { ...benefits, extra_memory_mib: 256 };
  await grant({ sql, ownerId, benefits: withMemory });
  await apply(MEMORY);
  await expect(apply(DOMAINS)).rejects.toThrow('Review legacy domain allowances');
  await grant({ sql, ownerId, benefits: { ...withMemory, extra_custom_domains: 1 } });
  await apply(DOMAINS);
  expect([
    ...(await sql`SELECT d.id,d.memory_mib,d.activation,h.hostname FROM nibrun.desired_deployments d
    JOIN nibrun.app_hostnames h ON d.app_id=h.app_id WHERE d.app_id=${appId}`),
  ]).toEqual([
    { id: deploymentId, memory_mib: 512, activation: 'always', hostname: 'kept.example.test' },
  ]);
});
