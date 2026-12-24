import type { TypedSQL } from '@ilbertt/bun-sqlgen';
import { setOperationContext } from '#db/operation-context.ts';
import type { Queries } from '#db/queries.gen.ts';
import type { accountCapacity } from '#lib/account-plan.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { OperationClient } from '#lib/operation-client.ts';
import { excessMemoryApps } from '#repositories/memory-limits.ts';

type OwnerTransaction = { tx: TypedSQL<Queries>; ownerId: OwnerId };

export function alwaysOnApps({ tx, ownerId }: OwnerTransaction) {
  return tx.SelectAlwaysOnApps`
    SELECT id FROM nibrun.apps WHERE owner_id = ${ownerId} AND activation = 'always'
      AND state IN ('active', 'suspended')
    ORDER BY created_at, id
  `;
}

export async function enforcePlan({
  tx,
  ownerId,
  limits,
}: OwnerTransaction & {
  limits: ReturnType<typeof accountCapacity>['limits'];
}) {
  const slots = await alwaysOnApps({ tx, ownerId });
  for (const { id } of slots.slice(limits.alwaysOn)) {
    // The audit trigger consumes the action hint for each row.
    await setOperationContext({ tx, client: OperationClient.System, configAction: 'app.updated' });
    await tx.ReleaseExcessSlot`
      UPDATE nibrun.apps SET activation = 'on-request'
      WHERE owner_id = ${ownerId} AND id = ${id} AND activation = 'always'
        AND state IN ('active','suspended')
    `;
  }
  if (limits.apps !== null) {
    await setOperationContext({ tx, client: OperationClient.System });
    await tx.SuspendExcessApps`
      UPDATE nibrun.apps SET state = 'suspended'
      WHERE owner_id = ${ownerId} AND state = 'active'
        AND id IN (SELECT app_id FROM nibrun.excess_apps(${ownerId}, ${limits.apps}))
    `;
  }
  for (const row of await excessMemoryApps({
    tx,
    ownerId,
    extraMemoryMib: limits.extraMemoryMib,
  })) {
    if (row.state === 'active') {
      await setOperationContext({ tx, client: OperationClient.System });
      await tx.SuspendExcessMemory`
        UPDATE nibrun.apps SET state = 'suspended'
        WHERE owner_id = ${ownerId} AND id = ${row.app_id} AND state = 'active'
      `;
    }
  }
}

export async function lockExistingProfile({ tx, ownerId }: OwnerTransaction) {
  const [locked] = await tx.LockProfileForAdmission`
    SELECT p.owner_id FROM nibrun.profiles p
    WHERE p.owner_id = ${ownerId} FOR UPDATE
  `;
  return locked !== undefined;
}

export async function lockProfile(input: OwnerTransaction) {
  if (!(await lockExistingProfile(input))) {
    throw new Error('The owner has no profile.');
  }
}
