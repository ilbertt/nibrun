import type { PlanId } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import { CurrentSubscriptionStatusSchema } from '#lib/api/account.ts';
import { RecoveryStatusSchema } from '#lib/api/billing.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { BadGatewayError } from '#lib/errors.ts';
import { benefitTotals } from '#lib/polar/benefits.ts';
import type { PolarConfig } from '#lib/polar/config.ts';
import { purchasedAddOns } from '#lib/polar/purchases.ts';
import type { BillingOwnersRepositoryContract } from '#repositories/billing-owners.repository.ts';
import type { PolarRepositoryContract, PolarSubscription } from '#repositories/polar.repository.ts';
import type { PolarEventsRepositoryContract } from '#repositories/polar-events.repository.ts';
import type {
  SubscriptionSnapshot,
  SubscriptionsRepositoryContract,
} from '#repositories/subscriptions.repository.ts';
import { Service } from '#services/service.ts';

type Reconciliation = {
  owners: BillingOwnersRepositoryContract;
  events: Pick<PolarEventsRepositoryContract, 'cutoff' | 'pending' | 'completeThrough'>;
};

function isCurrent(row: PolarSubscription) {
  return (
    Value.Check(CurrentSubscriptionStatusSchema, row.status) &&
    row.current_period_end !== null &&
    Date.parse(row.current_period_end) > Date.now() &&
    (!row.ends_at || Date.parse(row.ends_at) > Date.now())
  );
}

function preferred({
  candidate,
  previous,
}: {
  candidate: PolarSubscription;
  previous: PolarSubscription;
}) {
  if (isCurrent(candidate) !== isCurrent(previous)) {
    return isCurrent(candidate);
  }
  const needsRecovery = Value.Check(RecoveryStatusSchema, candidate.status);
  if (needsRecovery !== Value.Check(RecoveryStatusSchema, previous.status)) {
    return needsRecovery;
  }
  return Date.parse(candidate.created_at) > Date.parse(previous.created_at);
}

export class SubscriptionSyncService extends Service {
  private readonly plans = new Map<string, PlanId>();

  constructor(
    private readonly deps: {
      polar: Pick<PolarRepositoryContract, 'subscriptions' | 'grants'>;
      products: PolarConfig['products'];
      subscriptions: SubscriptionsRepositoryContract;
    },
  ) {
    super();
    for (const planId of Object.keys(deps.products) as PlanId[]) {
      const product = deps.products[planId];
      if (product) {
        this.plans.set(product, planId);
      }
    }
  }

  private async collect(target: { ownerId: OwnerId; customerId: string } | null) {
    const selected = new Map<string, PolarSubscription>();
    for await (const candidate of this.deps.polar.subscriptions(target?.ownerId ?? null)) {
      if (
        target &&
        (candidate.customer_id !== target.customerId ||
          candidate.customer.external_id !== target.ownerId)
      ) {
        throw new BadGatewayError('Polar customer mismatch.');
      }
      if (
        !candidate.customer.external_id ||
        !this.plans.has(candidate.product_id) ||
        !candidate.current_period_end
      ) {
        continue;
      }
      const previous = selected.get(candidate.customer_id);
      if (!previous || preferred({ candidate, previous })) {
        selected.set(candidate.customer_id, candidate);
      }
    }
    return selected;
  }

  async refresh(target: { ownerId: OwnerId; customerId: string }) {
    // Order reads by their start, not their completion: an older slow request may finish last.
    const observedAt = new Date();
    const [subscriptions, grants] = await Promise.all([
      this.collect(target),
      Array.fromAsync(this.deps.polar.grants(target.ownerId)),
    ]);
    if (
      grants.some(
        (g) => g.customer_id !== target.customerId || g.customer.external_id !== target.ownerId,
      )
    ) {
      throw new BadGatewayError('Polar grant customer mismatch.');
    }
    const selected = subscriptions.get(target.customerId);
    await this.deps.subscriptions.observe({
      ...target,
      observedAt,
      benefits: benefitTotals(grants),
      snapshot: selected
        ? await this.snapshot({ selected, observedAt, ownerId: target.ownerId })
        : null,
    });
  }

  async reconcile({ owners, events }: Reconciliation) {
    const before = await events.cutoff();
    const subscriptions = await this.collect(null);
    const customers = new Map<string, string>();
    for (const [id, subscription] of subscriptions) {
      if (subscription.customer.external_id) {
        customers.set(id, subscription.customer.external_id);
      }
    }
    // The global lists discover missed deliveries. Only a scoped refresh can revoke
    // capacity: records may move between pages while we scan.
    for await (const grant of this.deps.polar.grants(null)) {
      if (grant.customer.external_id && grant.manually_granted_at) {
        customers.set(grant.customer_id, grant.customer.external_id);
      }
    }
    for (const row of await this.deps.subscriptions.grantedCustomers()) {
      customers.set(row.polar_customer_id, row.owner_id);
    }
    for (const { owner_id: ownerId, customer_id: customerId } of await events.pending(before)) {
      customers.set(customerId, ownerId);
    }
    let failed = 0;
    for (const [customerId, externalId] of customers) {
      try {
        const ownerId = await owners.resolve({ externalId, customerId });
        if (ownerId) {
          await this.refresh({ ownerId, customerId });
          await events.completeThrough({ ownerId, customerId, before });
        }
      } catch {
        failed++;
        this.logger.error('Polar customer refresh failed; retrying on the next pass.');
      }
    }
    return failed;
  }

  private async snapshot({
    selected,
    observedAt,
    ownerId,
  }: {
    selected: PolarSubscription;
    observedAt: Date;
    ownerId: OwnerId;
  }) {
    const planId = this.plans.get(selected.product_id);
    if (!planId || !selected.current_period_end) {
      throw new BadGatewayError();
    }
    const previous = await this.deps.subscriptions.findByOwner({ ownerId });
    const purchased = purchasedAddOns({ selected, planId, previous });
    const snapshot: SubscriptionSnapshot = {
      polar_customer_id: selected.customer_id,
      polar_subscription_id: selected.id,
      plan_id: planId,
      purchased_always_on: purchased.alwaysOn,
      purchased_memory_mib: purchased.memoryMib,
      status: selected.status,
      current_period_end: new Date(selected.current_period_end),
      cancel_at_period_end: selected.cancel_at_period_end,
      ends_at: selected.ends_at ? new Date(selected.ends_at) : null,
      observed_at: observedAt,
    };
    return snapshot;
  }
}
