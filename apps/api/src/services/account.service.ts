import { transitionLimit } from '#lib/account-plan.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import type { AccountRepositoryContract } from '#repositories/account.repository.ts';
import type { SubscriptionsRepositoryContract } from '#repositories/subscriptions.repository.ts';
import { Service } from '#services/service.ts';

export class AccountService extends Service {
  constructor(
    private readonly repos: {
      account: AccountRepositoryContract;
      subscriptions: Pick<SubscriptionsRepositoryContract, 'capacity'>;
    },
  ) {
    super();
  }

  async get({ ownerId }: { ownerId: OwnerId }) {
    const [profile, { billing, limits }, apps] = await Promise.all([
      this.repos.account.profile({ ownerId }),
      this.repos.subscriptions.capacity(ownerId),
      this.repos.account.allocations({ ownerId }),
    ]);
    if (!profile) {
      throw new Error('Missing account profile.');
    }

    return {
      billing,
      limits: {
        ...limits,
        apps: transitionLimit({ apps: limits.apps, legacy: profile.quota_apps_max_count }),
      },
      features: {
        customDomains: limits.customDomains > 0,
        customBuckets: profile.feature_custom_buckets_allowed,
      },
      allocations: apps.map((app) => ({
        appId: app.id,
        alwaysOn: app.activation === 'always',
        memoryMib: app.memory_mib,
      })),
    };
  }
}
