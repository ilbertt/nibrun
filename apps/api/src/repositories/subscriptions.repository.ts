import { DEFAULT_INSTANCE_RESOURCES } from '@repo/api-constants';
import type { ISubscriptionsColumns, Queries } from '#db/queries.gen.ts';
import { accountCapacity } from '#lib/account-plan.ts';
import { CURRENT_SUBSCRIPTION_STATUSES } from '#lib/api/account.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import type { Benefits } from '#lib/polar/benefits.ts';
import { enforcePlan, lockProfile } from '#repositories/plan-limits.ts';
import { Repository } from '#repositories/repository.ts';

export type SubscriptionSnapshot = Omit<
  ISubscriptionsColumns,
  'id' | 'created_at' | 'updated_at' | 'owner_id'
>;
export type SubscriptionRow = Queries['SelectOwnerSubscription'];
type Observation = {
  ownerId: OwnerId;
  customerId: string;
  observedAt: Date;
  snapshot: SubscriptionSnapshot | null;
  benefits: Benefits;
};

export abstract class SubscriptionsRepositoryContract {
  abstract capacity(ownerId: OwnerId): Promise<ReturnType<typeof accountCapacity>>;
  abstract findByOwner(input: { ownerId: OwnerId }): Promise<SubscriptionRow | null>;
  abstract observe(input: Observation): Promise<boolean>;
  abstract grantedCustomers(): Promise<Queries['SelectGrantedCustomers'][]>;
}

export class SubscriptionsRepository extends Repository implements SubscriptionsRepositoryContract {
  grantedCustomers() {
    return this.sql.SelectGrantedCustomers`
      SELECT owner_id, polar_customer_id FROM nibrun.polar_benefits
      WHERE extra_apps > 0 OR extra_always_on > 0 OR extra_custom_domains > 0 OR extra_memory_mib > 0
    `;
  }

  async benefits(ownerId: OwnerId) {
    const [row] = await this.sql.SelectPolarBenefits`
      SELECT extra_apps, extra_always_on, extra_custom_domains, extra_memory_mib
      FROM nibrun.polar_benefits WHERE owner_id = ${ownerId}
    `;
    return row ?? null;
  }

  observe({ ownerId, customerId, observedAt, snapshot, benefits }: Observation) {
    return this.sql.begin(async (tx) => {
      await lockProfile({ tx, ownerId });
      const repo = new SubscriptionsRepository(tx);
      const previous = await repo.findByOwner({ ownerId });
      if (
        previous &&
        (previous.polar_customer_id !== customerId || previous.observed_at >= observedAt)
      ) {
        return false;
      }
      const [saved] = await tx.SavePolarBenefits`
        INSERT INTO nibrun.polar_benefits AS current
          (owner_id, polar_customer_id, observed_at, extra_apps, extra_always_on, extra_custom_domains, extra_memory_mib)
        VALUES (${ownerId}, ${customerId}, ${observedAt}, ${benefits.extra_apps},
          ${benefits.extra_always_on}, ${benefits.extra_custom_domains}, ${benefits.extra_memory_mib})
        ON CONFLICT (owner_id) DO UPDATE SET
          observed_at = EXCLUDED.observed_at, extra_apps = EXCLUDED.extra_apps,
          extra_always_on = EXCLUDED.extra_always_on, extra_custom_domains = EXCLUDED.extra_custom_domains,
          extra_memory_mib = EXCLUDED.extra_memory_mib
        WHERE current.owner_id = ${ownerId} AND current.polar_customer_id = EXCLUDED.polar_customer_id
          AND current.observed_at < EXCLUDED.observed_at
        RETURNING id
      `;
      if (!saved) {
        return false;
      }
      if (snapshot) {
        if (
          snapshot.polar_customer_id !== customerId ||
          !(await repo.save({ ownerId, snapshot }))
        ) {
          throw new Error('Subscription and benefit observations disagree.');
        }
      }
      const { limits } = accountCapacity({ subscription: snapshot ?? previous, benefits });
      await enforcePlan({ tx, ownerId, limits });
      return true;
    });
  }

  async capacity(ownerId: OwnerId) {
    const [subscription, benefits] = await Promise.all([
      this.findByOwner({ ownerId }),
      this.benefits(ownerId),
    ]);
    return accountCapacity({ subscription, benefits });
  }

  async plan(ownerId: OwnerId) {
    return (await this.capacity(ownerId)).limits;
  }

  async expire({ limit }: { limit: number }) {
    const [active, trialing] = CURRENT_SUBSCRIPTION_STATUSES;
    const free = accountCapacity({ subscription: null, benefits: null }).limits;
    const due = await this.sql.SelectOverdueAccounts`
      WITH usage AS (
        SELECT owner_id, count(*) AS apps, count(*) FILTER (WHERE activation = 'always') AS slots
        FROM nibrun.apps WHERE state IN ('active', 'suspended')
        GROUP BY owner_id
      )
      SELECT p.owner_id
      FROM usage u
      JOIN nibrun.profiles p ON p.owner_id = u.owner_id
      JOIN auth."user" account ON account.id = p.owner_id
      LEFT JOIN nibrun.subscriptions s ON s.owner_id = p.owner_id
      LEFT JOIN nibrun.polar_benefits b ON b.owner_id = p.owner_id
      WHERE account."isAnonymous" IS NOT TRUE
        AND (s.id IS NULL OR s.status NOT IN (${active}, ${trialing})
          OR s.current_period_end <= now() OR s.ends_at <= now())
        AND (u.slots > ${free.alwaysOn}::integer + COALESCE(b.extra_always_on, 0)
          OR EXISTS (
            SELECT 1 FROM nibrun.app_memory m
            WHERE m.owner_id = p.owner_id
            HAVING sum(greatest(m.reserved_mib - ${DEFAULT_INSTANCE_RESOURCES.memoryMib}::integer, 0))
              > COALESCE(b.extra_memory_mib, 0)
              AND bool_or(m.state = 'active' AND m.reserved_mib > ${DEFAULT_INSTANCE_RESOURCES.memoryMib}::integer)
          )
          OR (u.apps > ${free.apps}::integer + COALESCE(b.extra_apps, 0) AND EXISTS (
            SELECT 1 FROM nibrun.excess_apps(p.owner_id, ${free.apps}::integer + COALESCE(b.extra_apps, 0)) e
            WHERE e.state = 'active'
          )))
      ORDER BY p.id LIMIT ${limit}
    `;
    for (const { owner_id: ownerId } of due) {
      await this.sql.begin(async (tx) => {
        await lockProfile({ tx, ownerId });
        const limits = await new SubscriptionsRepository(tx).plan(ownerId);
        await enforcePlan({ tx, ownerId, limits });
      });
    }
  }

  async findByOwner({ ownerId }: { ownerId: OwnerId }): Promise<SubscriptionRow | null> {
    const [row] = await this.sql.SelectOwnerSubscription`
      SELECT polar_customer_id, polar_subscription_id, plan_id, status,
             current_period_end, cancel_at_period_end, ends_at, observed_at,
             purchased_always_on, purchased_memory_mib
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
        current_period_end, cancel_at_period_end, ends_at, observed_at,
        purchased_always_on, purchased_memory_mib
      ) VALUES (
        ${ownerId}, ${snapshot.polar_customer_id}, ${snapshot.polar_subscription_id},
        ${snapshot.plan_id}, ${snapshot.status}, ${snapshot.current_period_end},
        ${snapshot.cancel_at_period_end}, ${snapshot.ends_at}, ${snapshot.observed_at},
        ${snapshot.purchased_always_on}, ${snapshot.purchased_memory_mib}
      )
      ON CONFLICT (owner_id) DO UPDATE SET
        polar_subscription_id = EXCLUDED.polar_subscription_id,
        plan_id = EXCLUDED.plan_id,
        purchased_always_on = EXCLUDED.purchased_always_on,
        purchased_memory_mib = EXCLUDED.purchased_memory_mib,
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
