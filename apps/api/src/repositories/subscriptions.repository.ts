import { PRICING_PLANS } from '@repo/global-constants';
import type { ISubscriptionsColumns, Queries } from '#db/queries.gen.ts';
import { currentBilling } from '#lib/account-plan.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { Repository } from '#repositories/repository.ts';

export type SubscriptionSnapshot = Omit<
  ISubscriptionsColumns,
  'id' | 'created_at' | 'updated_at' | 'owner_id'
>;
export type SubscriptionRow = Queries['SelectOwnerSubscription'];

export abstract class SubscriptionsRepositoryContract {
  abstract findByOwner(input: { ownerId: OwnerId }): Promise<SubscriptionRow | null>;
  abstract save(input: { ownerId: OwnerId; snapshot: SubscriptionSnapshot }): Promise<boolean>;
}

export class SubscriptionsRepository extends Repository implements SubscriptionsRepositoryContract {
  async plan(ownerId: OwnerId) {
    const subscription = await this.findByOwner({ ownerId });
    return PRICING_PLANS[currentBilling(subscription).planId];
  }

  async findByOwner({ ownerId }: { ownerId: OwnerId }): Promise<SubscriptionRow | null> {
    const [row] = await this.sql.SelectOwnerSubscription`
      SELECT polar_customer_id, polar_subscription_id, plan_id, status,
             current_period_end, cancel_at_period_end, ends_at, observed_at
      FROM nibrun.subscriptions WHERE owner_id = ${ownerId}
    `;
    return row ?? null;
  }

  async save({
    ownerId,
    snapshot,
  }: {
    ownerId: OwnerId;
    snapshot: SubscriptionSnapshot;
  }): Promise<boolean> {
    const [saved] = await this.sql.SaveOwnerSubscription`
      INSERT INTO nibrun.subscriptions AS current (
        owner_id, polar_customer_id, polar_subscription_id, plan_id, status,
        current_period_end, cancel_at_period_end, ends_at, observed_at
      ) VALUES (
        ${ownerId}, ${snapshot.polar_customer_id}, ${snapshot.polar_subscription_id},
        ${snapshot.plan_id}, ${snapshot.status}, ${snapshot.current_period_end},
        ${snapshot.cancel_at_period_end}, ${snapshot.ends_at}, ${snapshot.observed_at}
      )
      ON CONFLICT (owner_id) DO UPDATE SET
        polar_subscription_id = EXCLUDED.polar_subscription_id,
        plan_id = EXCLUDED.plan_id,
        status = EXCLUDED.status,
        current_period_end = EXCLUDED.current_period_end,
        cancel_at_period_end = EXCLUDED.cancel_at_period_end,
        ends_at = EXCLUDED.ends_at,
        observed_at = EXCLUDED.observed_at
      WHERE current.owner_id = ${ownerId}
        AND current.polar_customer_id = EXCLUDED.polar_customer_id
        AND current.observed_at < EXCLUDED.observed_at
      RETURNING id
    `;
    return saved !== undefined;
  }
}
