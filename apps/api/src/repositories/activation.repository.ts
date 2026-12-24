import type { TypedSQL } from '@ilbertt/bun-sqlgen';
import type { AppId } from '@repo/protocol';
import { setOperationContext } from '#db/operation-context.ts';
import type { Queries } from '#db/queries.gen.ts';
import type { AppActivation } from '#lib/api/app.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import type { OperationAttribution } from '#lib/operation-client.ts';
import { lockAppForMutation } from '#repositories/apps.repository.ts';
import { lockProfile } from '#repositories/plan-limits.ts';
import { Repository } from '#repositories/repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';

export type ActivationChange = OperationAttribution & {
  ownerId: OwnerId;
  appId: AppId;
  activation: AppActivation;
};

type Result = 'accepted' | 'missing' | 'deleting' | 'full';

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
      if (app.activation === activation) {
        return 'accepted';
      }
      if (activation === 'always' && !(await hasSlot({ tx, ownerId }))) {
        return 'full';
      }
      await setOperationContext({ tx, client, configAction: 'app.updated' });
      await tx.SetPlanActivation`
        UPDATE nibrun.apps SET activation = ${activation}
        WHERE id = ${appId} AND owner_id = ${ownerId}
      `;
      return 'accepted';
    });
  }
}

async function hasSlot({ tx, ownerId }: { tx: TypedSQL<Queries>; ownerId: OwnerId }) {
  const plan = await new SubscriptionsRepository(tx).plan(ownerId);
  const slots = await tx.SelectAlwaysOnApps`
    SELECT id FROM nibrun.apps WHERE owner_id = ${ownerId} AND activation = 'always'
      AND state IN ('active', 'suspended')
    ORDER BY created_at, id
  `;
  return slots.length < plan.alwaysOn;
}
