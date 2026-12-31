import { allocatedCapacity, monthlyPrice } from '#lib/add-ons.ts';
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

  async billing(ownerId: OwnerId) {
    const { billing, purchased, limits, recoveryStatus } =
      await this.repos.subscriptions.capacity(ownerId);
    return {
      ...monthlyPrice({ planId: billing.planId, addOns: purchased }),
      subscription: billing.subscription,
      recoveryStatus,
      limits,
    };
  }

  async get({ ownerId }: { ownerId: OwnerId }) {
    const [profile, { billing, limits, purchased, complimentary }, apps] = await Promise.all([
      this.repos.account.profile({ ownerId }),
      this.repos.subscriptions.capacity(ownerId),
      this.repos.account.allocations({ ownerId }),
    ]);
    if (!profile) {
      throw new Error('Missing account profile.');
    }

    const allocated = allocatedCapacity(apps);
    return {
      capacity: {
        purchased,
        complimentary,
        allocated,
        available: {
          alwaysOn: Math.max(0, limits.alwaysOn - allocated.alwaysOn),
          memoryMib: Math.max(0, limits.extraMemoryMib - allocated.memoryMib),
        },
      },
      billing,
      limits,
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
