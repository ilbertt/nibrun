import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { SQL } from 'bun';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

let sql: SQL;
const CALLBACK_TEST_TIMEOUT_MS = 15_000;
const ACCOUNT_CREATION_MIGRATION = '0108_record_permanent_account_creation.sql';

beforeAll(async function startDatabase() {
  sql = await startTestDatabase(ACCOUNT_CREATION_MIGRATION);
});

afterAll(async function stopDatabase() {
  await stopTestDatabase(sql);
});

test(
  'GitHub, Google and AgentID callbacks record only permanent account creation in Postgres',
  async function authenticatesThroughProviderCallbacks() {
    // Controller suites replace the auth factory with a memory adapter in this process.
    const child = Bun.spawn(
      [process.execPath, 'run', 'tests/support/social-sign-in.ts', ACCOUNT_CREATION_MIGRATION],
      {
        cwd: new URL('../..', import.meta.url).pathname,
        env: process.env,
        stdin: 'ignore',
        stdout: 'pipe',
        stderr: 'pipe',
      },
    );
    const [exitCode, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    expect(exitCode, `${stdout}\n${stderr}`).toBe(0);
  },
  CALLBACK_TEST_TIMEOUT_MS,
);
