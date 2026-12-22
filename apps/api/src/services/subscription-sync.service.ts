import type { PaidPlanId } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import { CurrentSubscriptionStatusSchema } from '#lib/api/account.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { BadGatewayError } from '#lib/errors.ts';
import type { PolarConfig } from '#lib/polar/config.ts';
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
  return Date.parse(candidate.created_at) > Date.parse(previous.created_at);
}

export class SubscriptionSyncService extends Service {
  private readonly plans = new Map<string, PaidPlanId>();

  constructor(
    private readonly deps: {
      polar: Pick<PolarRepositoryContract, 'subscriptions'>;
      products: PolarConfig['products'];
      subscriptions: SubscriptionsRepositoryContract;
    },
  ) {
    super();
    for (const planId of Object.keys(deps.products) as PaidPlanId[]) {
      this.plans.set(deps.products[planId], planId);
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
    const selected = (await this.collect(target)).get(target.customerId);
    if (selected) {
      await this.save({ ownerId: target.ownerId, selected, observedAt });
    }
  }

  async reconcile({ owners, events }: Reconciliation) {
    const before = await events.cutoff();
    const observedAt = new Date();
    const subscriptions = await this.collect(null);
    for (const { owner_id: ownerId, customer_id: customerId } of await events.pending(before)) {
      if (subscriptions.get(customerId)?.customer.external_id === ownerId) {
        continue;
      }
      try {
        if (await owners.resolve({ externalId: ownerId, customerId })) {
          await this.refresh({ ownerId, customerId });
          await events.completeThrough({ ownerId, customerId, before });
        }
      } catch {
        this.logger.error('Pending Polar delivery failed; retrying on the next pass.');
      }
    }
    await this.applyScan({ owners, events, subscriptions, observedAt, before });
  }

  private async applyScan({
    owners,
    events,
    subscriptions,
    observedAt,
    before,
  }: Reconciliation & {
    subscriptions: Map<string, PolarSubscription>;
    observedAt: Date;
    before: string;
  }) {
    for (const [customerId, selected] of subscriptions) {
      const externalId = selected.customer.external_id;
      if (!externalId) {
        continue;
      }
      try {
        const ownerId = await owners.resolve({ externalId, customerId });
        if (ownerId) {
          await this.save({ ownerId, selected, observedAt });
          await events.completeThrough({ ownerId, customerId, before });
        }
      } catch {
        this.logger.error('Polar customer refresh failed; retrying on the next pass.');
      }
    }
  }

  private async save({
    ownerId,
    selected,
    observedAt,
  }: {
    ownerId: OwnerId;
    selected: PolarSubscription;
    observedAt: Date;
  }) {
    const planId = this.plans.get(selected.product_id);
    if (!planId || !selected.current_period_end) {
      throw new BadGatewayError();
    }
    const snapshot: SubscriptionSnapshot = {
      polar_customer_id: selected.customer_id,
      polar_subscription_id: selected.id,
      plan_id: planId,
      status: selected.status,
      current_period_end: new Date(selected.current_period_end),
      cancel_at_period_end: selected.cancel_at_period_end,
      ends_at: selected.ends_at ? new Date(selected.ends_at) : null,
      observed_at: observedAt,
    };
    await this.deps.subscriptions.save({ ownerId, snapshot });
  }
}
