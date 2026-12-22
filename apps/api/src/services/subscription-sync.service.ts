import type { PaidPlanId } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import { CurrentSubscriptionStatusSchema } from '#lib/api/account.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { BadGatewayError } from '#lib/errors.ts';
import type { PolarConfig } from '#lib/polar/config.ts';
import type { PolarRepositoryContract, PolarSubscription } from '#repositories/polar.repository.ts';
import type {
  SubscriptionSnapshot,
  SubscriptionsRepositoryContract,
} from '#repositories/subscriptions.repository.ts';
import { Service } from '#services/service.ts';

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

  async refresh({ ownerId, customerId }: { ownerId: OwnerId; customerId: string }) {
    // Order reads by their start, not their completion: an older slow request may finish last.
    const observedAt = new Date();
    let selected: PolarSubscription | undefined;
    for await (const candidate of this.deps.polar.subscriptions(ownerId)) {
      if (candidate.customer_id !== customerId || candidate.customer.external_id !== ownerId) {
        throw new BadGatewayError('Polar customer mismatch.');
      }
      if (!this.plans.has(candidate.product_id) || !candidate.current_period_end) {
        continue;
      }
      if (!selected || preferred({ candidate, previous: selected })) {
        selected = candidate;
      }
    }
    if (!selected) {
      return;
    }
    const planId = this.plans.get(selected.product_id);
    if (!planId || !selected.current_period_end) {
      throw new BadGatewayError();
    }
    const snapshot: SubscriptionSnapshot = {
      polar_customer_id: customerId,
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
