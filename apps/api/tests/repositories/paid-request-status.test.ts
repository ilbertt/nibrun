import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { Value } from '@sinclair/typebox/value';
import type { SQL } from 'bun';
import type { IPaidRequestsColumns, Queries } from '#db/queries.gen.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { PaidRequestsRepository } from '#repositories/paid-requests.repository.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';

const OWNER_ID = Value.Parse(OwnerIdSchema, 'paid-status-owner');
const DATABASE_START_TIMEOUT_MS = 180_000;
let sql: SQL;

beforeAll(async function startDatabase() {
  sql = await startTestDatabase();
  await sql.unsafe(
    `INSERT INTO auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
     VALUES ($1, $1, $2, true, now(), now())`,
    [OWNER_ID, `${OWNER_ID}@example.test`],
  );
}, DATABASE_START_TIMEOUT_MS);

afterAll(async function stopDatabase() {
  await stopTestDatabase(sql);
}, DATABASE_START_TIMEOUT_MS);

test('new paid requests are waiting and the database rejects invalid statuses', async () => {
  await sql.begin(async function checkStatusConstraint(transaction) {
    const [inserted] = await transaction.unsafe(
      `INSERT INTO nibrun.paid_requests (owner_id, request_type, requested_apps_amount)
       VALUES ($1, 'apps', 10)
       RETURNING request_status, request_status_changed_at = now() AS status_set_now`,
      [OWNER_ID],
    );
    expect(inserted).toEqual({ request_status: 'waiting', status_set_now: true });

    for (const [status, errno] of [
      ['unknown', '23514'],
      [null, '23502'],
    ] as const) {
      await expect(
        transaction.savepoint(async function refuseStatus(savepoint) {
          await savepoint.unsafe(
            `UPDATE nibrun.paid_requests SET request_status = $2 WHERE owner_id = $1`,
            [OWNER_ID, status],
          );
        }),
      ).rejects.toMatchObject({ errno });
    }

    await transaction.unsafe('DELETE FROM nibrun.paid_requests WHERE owner_id = $1', [OWNER_ID]);
  });
});

test('only an actual status change moves the status timestamp, even when a customer resubmits', async () => {
  await sql.begin(async function checkStatusTimestamp(transaction) {
    const timestamp = new Date('2000-01-01T00:00:00Z');
    await transaction.unsafe(
      `INSERT INTO nibrun.paid_requests
         (owner_id, request_type, requested_apps_amount, request_status, request_status_changed_at, updated_at)
       VALUES ($1, 'apps', 10, 'replied', $2, $2)`,
      [OWNER_ID, timestamp],
    );

    const repository = new PaidRequestsRepository(withTypes<Queries>(transaction));
    await repository.save({
      ownerId: OWNER_ID,
      request: { requestType: 'apps', requestedAppsAmount: 20 },
    });
    const [resubmitted] = await transaction.unsafe<
      (Pick<
        IPaidRequestsColumns,
        'request_status' | 'request_status_changed_at' | 'requested_apps_amount'
      > & { readonly row_updated_now: boolean })[]
    >(
      `SELECT request_status, request_status_changed_at, requested_apps_amount,
              updated_at = now() AS row_updated_now
       FROM nibrun.paid_requests WHERE owner_id = $1`,
      [OWNER_ID],
    );
    expect(resubmitted).toEqual({
      request_status: 'replied',
      request_status_changed_at: timestamp,
      requested_apps_amount: 20,
      row_updated_now: true,
    });

    const [unchanged] = await transaction.unsafe(
      `UPDATE nibrun.paid_requests SET request_status = 'replied' WHERE owner_id = $1
       RETURNING request_status_changed_at`,
      [OWNER_ID],
    );
    expect(unchanged?.request_status_changed_at).toEqual(timestamp);

    for (const status of ['confirmed', 'rejected']) {
      const [changed] = await transaction.unsafe(
        `UPDATE nibrun.paid_requests SET request_status = $2 WHERE owner_id = $1
         RETURNING request_status, request_status_changed_at = now() AS status_set_now`,
        [OWNER_ID, status],
      );
      expect(changed).toEqual({
        request_status: status,
        status_set_now: true,
      });
    }
    await transaction.unsafe('DELETE FROM nibrun.paid_requests WHERE owner_id = $1', [OWNER_ID]);
  });
});
