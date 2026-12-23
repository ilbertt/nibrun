import type { TypedSQL } from '@ilbertt/bun-sqlgen';
import type { PricingPlan } from '@repo/global-constants';
import { setOperationContext } from '#db/operation-context.ts';
import type { Queries } from '#db/queries.gen.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { OperationClient } from '#lib/operation-client.ts';
import { PlanGrantsRepository } from '#repositories/plan-grants.repository.ts';

type OwnerTransaction = { tx: TypedSQL<Queries>; ownerId: OwnerId };

export async function lockProfile({ tx, ownerId }: OwnerTransaction) {
  const [locked] = await tx.LockProfileForAdmission`
    SELECT p.apps_limit_override FROM nibrun.profiles p
    WHERE p.owner_id = ${ownerId} FOR UPDATE
  `;
  if (!locked) {
    throw new Error('The owner has no profile.');
  }
  return locked;
}

export async function enforcePlan({ tx, ownerId, plan }: OwnerTransaction & { plan: PricingPlan }) {
  const slots = await new PlanGrantsRepository(tx).allocations({ ownerId });
  for (const { id } of slots.slice(plan.alwaysOn)) {
    // The operation trigger consumes its action hint once per row.
    await setOperationContext({ tx, client: OperationClient.System, configAction: 'app.updated' });
    await tx.ReleaseExcessSlot`
      UPDATE nibrun.apps SET activation = 'on-request', plan_always_on_since = NULL
      WHERE owner_id = ${ownerId} AND id = ${id} AND plan_always_on_since IS NOT NULL
        AND state IN ('active', 'suspended')
    `;
  }
  if (plan.apps !== null) {
    await setOperationContext({ tx, client: OperationClient.System });
    await tx.SuspendExcessApps`
      UPDATE nibrun.apps SET state = 'suspended'
      WHERE owner_id = ${ownerId} AND state = 'active'
        AND id IN (SELECT app_id FROM nibrun.excess_apps(${ownerId}, ${plan.apps}))
    `;
  }
}
