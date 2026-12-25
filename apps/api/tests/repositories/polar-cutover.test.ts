import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { SQL } from 'bun';
import { getMigrations } from '#lib/assets.ts';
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

test('upgrading without Polar grants preserves the deployment, RAM, activation and hostname', async () => {
  const { ownerId, appId, deploymentId } = await createDeployedApp({
    sql,
    name: 'legacy',
    memoryMib: 512,
    hostId: TEST_HOST_ID,
  });
  await sql`UPDATE nibrun.apps SET activation='always', quota_custom_domains_max_count=1 WHERE id=${appId}`;
  await sql`INSERT INTO nibrun.app_hostnames (app_id,hostname,kind,state) VALUES (${appId},'kept.example.test','custom','active')`;
  await sql`UPDATE nibrun.profiles SET quota_apps_max_count=3 WHERE owner_id=${ownerId}`;

  await apply(APP_LIMITS);
  await apply(MEMORY);
  await apply(DOMAINS);
  expect([
    ...(await sql`SELECT owner_id FROM nibrun.polar_benefits WHERE owner_id=${ownerId}`),
  ]).toEqual([]);
  expect([
    ...(await sql`SELECT d.id,d.memory_mib,d.activation,h.hostname FROM nibrun.desired_deployments d
    JOIN nibrun.app_hostnames h ON d.app_id=h.app_id WHERE d.app_id=${appId}`),
  ]).toEqual([
    { id: deploymentId, memory_mib: 512, activation: 'always', hostname: 'kept.example.test' },
  ]);
});
