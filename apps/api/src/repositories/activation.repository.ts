import type { TypedSQL } from '@ilbertt/bun-sqlgen';
import type { AppId } from '@repo/protocol';
import { setOperationContext } from '#db/operation-context.ts';
import type { Queries } from '#db/queries.gen.ts';
import type { AppActivation } from '#lib/api/app.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import type { OperationAttribution } from '#lib/operation-client.ts';
import { lockAppForMutation } from '#repositories/apps.repository.ts';
import { PlanGrantsRepository } from '#repositories/plan-grants.repository.ts';
import { lockProfile } from '#repositories/plan-limits.ts';
import { Repository } from '#repositories/repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';

export type ActivationChange = OperationAttribution & {
  ownerId: OwnerId;
  appId: AppId;
  activation: AppActivation;
};

type Result = 'accepted' | 'missing' | 'deleting' | 'manual' | 'full';

export abstract class ActivationRepositoryContract {
  abstract change(input: ActivationChange): Promise<Result>;
}

export class ActivationRepository extends Repository implements ActivationRepositoryContract {
  change({ ownerId, appId, client, activation }: ActivationChange) {
    return this.sql.begin(async (tx): Promise<Result> => {
      await lockProfile({ tx, ownerId });
      const app = await lockAppForMutation({ tx, ownerId, appId });
      if (!app) {
        return 'missing';
      }
      if (app.state === 'deleting') {
        return 'deleting';
      }
      const [current] = await tx.SelectActivationGrant`
        SELECT activation, plan_always_on_since FROM nibrun.apps
        WHERE id = ${appId} AND owner_id = ${ownerId}
      `;
      if (!current) {
        return 'missing';
      }
      if (current.activation === activation) {
        return 'accepted';
      }
      if (current.activation === 'always' && current.plan_always_on_since === null) {
        return 'manual';
      }
      if (activation === 'always' && !(await hasSlot({ tx, ownerId }))) {
        return 'full';
      }
      await setOperationContext({ tx, client, configAction: 'app.updated' });
      await tx.SetPlanActivation`
        UPDATE nibrun.apps SET activation = ${activation},
          plan_always_on_since = CASE WHEN ${activation}::text = 'always' THEN clock_timestamp() END
        WHERE id = ${appId} AND owner_id = ${ownerId}
      `;
      return 'accepted';
    });
  }
}

async function hasSlot({ tx, ownerId }: { tx: TypedSQL<Queries>; ownerId: OwnerId }) {
  const plan = await new SubscriptionsRepository(tx).plan(ownerId);
  const slots = await new PlanGrantsRepository(tx).allocations({ ownerId });
  return slots.length < plan.alwaysOn;
}
