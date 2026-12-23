import { PRICING_PLANS } from '@repo/global-constants';
import { currentBilling } from '#lib/account-plan.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import type { PlanGrantsRepositoryContract } from '#repositories/plan-grants.repository.ts';
import type { SubscriptionsRepositoryContract } from '#repositories/subscriptions.repository.ts';
import { Service } from '#services/service.ts';

export class AccountService extends Service {
  constructor(
    private readonly repos: {
      grants: PlanGrantsRepositoryContract;
      subscriptions: Pick<SubscriptionsRepositoryContract, 'findByOwner'>;
    },
  ) {
    super();
  }

  async get({ ownerId }: { ownerId: OwnerId }) {
    const [profile, subscription, apps, allocations] = await Promise.all([
      this.repos.grants.profile({ ownerId }),
      this.repos.subscriptions.findByOwner({ ownerId }),
      this.repos.grants.apps({ ownerId }),
      this.repos.grants.allocations({ ownerId }),
    ]);
    if (!profile) {
      throw new Error('Missing account profile.');
    }

    const billing = currentBilling(subscription);
    const plan = PRICING_PLANS[billing.planId];
    return {
      billing,
      limits: {
        apps: plan.apps === null ? null : profile.quota_apps_max_count,
        awake: plan.awake,
        alwaysOn: plan.alwaysOn,
      },
      features: {
        customDomains: plan.customDomains > 0,
        customBuckets: profile.feature_custom_buckets_allowed,
      },
      alwaysOnAppIds: allocations.map(({ id }) => id),
      appGrants: apps.map((app) => ({
        appId: app.id,
        alwaysOn: app.activation === 'always' && app.plan_always_on_since === null,
        customDomainLimit: app.quota_custom_domains_max_count,
        memoryMib: app.memory_mib,
      })),
    };
  }
}
