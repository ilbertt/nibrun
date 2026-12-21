import { type PlanId, PRICING_PLANS } from '@repo/global-constants';
import type { OwnerId } from '#lib/api/identifiers.ts';
import type { PlanGrantsRepositoryContract } from '#repositories/plan-grants.repository.ts';
import type {
  SubscriptionRow,
  SubscriptionsRepositoryContract,
} from '#repositories/subscriptions.repository.ts';
import { Service } from '#services/service.ts';

function currentPlanId(subscription: SubscriptionRow | null): PlanId {
  const now = Date.now();
  if (
    !subscription ||
    (subscription.status !== 'active' && subscription.status !== 'trialing') ||
    subscription.current_period_end.getTime() <= now ||
    (subscription.ends_at && subscription.ends_at.getTime() <= now)
  ) {
    return 'free';
  }
  return subscription.plan_id;
}

export class AccountPlanService extends Service {
  constructor(
    private readonly repos: {
      grants: PlanGrantsRepositoryContract;
      subscriptions: Pick<SubscriptionsRepositoryContract, 'findByOwner'>;
    },
  ) {
    super();
  }

  async get({ ownerId }: { ownerId: OwnerId }) {
    const [profile, subscription, apps] = await Promise.all([
      this.repos.grants.profile({ ownerId }),
      this.repos.subscriptions.findByOwner({ ownerId }),
      this.repos.grants.apps({ ownerId }),
    ]);
    if (!profile) {
      throw new Error('Missing account profile.');
    }

    const planId = currentPlanId(subscription);
    const plan = PRICING_PLANS[planId];
    return {
      planId,
      appLimit: plan.apps === null ? null : profile.quota_apps_max_count,
      awakeLimit: plan.awake,
      includedAlwaysOn: plan.alwaysOn,
      customDomains: plan.customDomains,
      customBuckets: profile.feature_custom_buckets_allowed,
      appGrants: apps.map((app) => ({
        appId: app.id,
        alwaysOn: app.activation === 'always',
        customDomainLimit: app.quota_custom_domains_max_count,
        memoryMib: app.memory_mib,
      })),
    };
  }
}
