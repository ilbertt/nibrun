import { PRICING_PLANS } from '@repo/global-constants';
import type { ISubscriptionsColumns, Queries } from '#db/queries.gen.ts';
import { currentBilling } from '#lib/account-plan.ts';
import { CURRENT_SUBSCRIPTION_STATUSES } from '#lib/api/account.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { enforcePlan, lockProfile } from '#repositories/plan-limits.ts';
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

  save({
    ownerId,
    snapshot,
  }: {
    ownerId: OwnerId;
    snapshot: SubscriptionSnapshot;
  }): Promise<boolean> {
    return this.sql.begin(async (tx) => {
      await lockProfile({ tx, ownerId });
      const [saved] = await tx.SaveOwnerSubscription`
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
      if (!saved) {
        return false;
      }
      const plan = PRICING_PLANS[currentBilling(snapshot).planId];
      await enforcePlan({ tx, ownerId, plan });
      return true;
    });
  }

  async expire({ limit }: { limit: number }) {
    const [active, trialing] = CURRENT_SUBSCRIPTION_STATUSES;
    const due = await this.sql.SelectOverdueAccounts`
      SELECT s.owner_id FROM nibrun.subscriptions s
      WHERE (s.status NOT IN (${active}, ${trialing})
             OR s.current_period_end <= now() OR s.ends_at <= now())
        AND (EXISTS (
          SELECT 1 FROM nibrun.apps a WHERE a.owner_id = s.owner_id
          AND a.plan_always_on_since IS NOT NULL AND a.state IN ('active', 'suspended')
        ) OR EXISTS (
          SELECT 1 FROM nibrun.excess_apps(s.owner_id, ${PRICING_PLANS.free.apps}) e
          WHERE e.state = 'active'
        ))
      ORDER BY s.id LIMIT ${limit}
    `;
    for (const { owner_id: ownerId } of due) {
      await this.sql.begin(async (tx) => {
        await lockProfile({ tx, ownerId });
        // A renewal may have committed between the batch read and taking the owner lock.
        const plan = await new SubscriptionsRepository(tx).plan(ownerId);
        if (plan.apps !== null) {
          await enforcePlan({ tx, ownerId, plan });
        }
      });
    }
  }
}
