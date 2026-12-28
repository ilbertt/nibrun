import type { OwnerId } from '#lib/api/identifiers.ts';
import { ConflictError } from '#lib/errors.ts';
import type { Benefits } from '#lib/polar/benefits.ts';
import {
  AccountRepository,
  type AccountRepositoryContract,
} from '#repositories/account.repository.ts';
import { lockProfile } from '#repositories/plan-limits.ts';
import { Repository } from '#repositories/repository.ts';
import {
  type SubscriptionRow,
  SubscriptionsRepository,
} from '#repositories/subscriptions.repository.ts';

export type PurchaseState = {
  subscription: SubscriptionRow;
  benefits: Benefits | null;
  allocations: Awaited<ReturnType<AccountRepositoryContract['allocations']>>;
  exceedsAppLimit: (limit: number) => Promise<boolean>;
};

type Change = {
  ownerId: OwnerId;
  confirm: (state: PurchaseState) => Promise<SubscriptionRow>;
};

export abstract class AddOnsRepositoryContract {
  abstract read(ownerId: OwnerId): Promise<BillingState>;
  abstract change(input: Change): Promise<void>;
}

export type BillingState = Omit<PurchaseState, 'subscription'> & {
  subscription: SubscriptionRow | null;
};

export class AddOnsRepository extends Repository implements AddOnsRepositoryContract {
  async read(ownerId: OwnerId) {
    const repo = new SubscriptionsRepository(this.sql);
    return {
      subscription: await repo.findByOwner({ ownerId }),
      benefits: await repo.benefits(ownerId),
      allocations: await new AccountRepository(this.sql).allocations({ ownerId }),
      exceedsAppLimit: async (limit: number) => {
        const rows = await this.sql.SelectActiveExcessApp`
          SELECT app_id FROM nibrun.excess_apps(${ownerId}, ${limit}) WHERE state = 'active' LIMIT 1
        `;
        return rows.length > 0;
      },
    };
  }

  async change({ ownerId, confirm }: Change) {
    await this.sql.begin(async (tx) => {
      // Allocations and webhook refreshes take this same lock. Neither can consume a slot
      // between checking a downgrade and confirming it with the provider.
      await lockProfile({ tx, ownerId });
      const repo = new SubscriptionsRepository(tx);
      const { subscription, ...state } = await new AddOnsRepository(tx).read(ownerId);
      if (!subscription) {
        throw new ConflictError('Start a subscription through checkout first.');
      }
      const snapshot = await confirm({ subscription, ...state });
      if (!(await repo.save({ ownerId, snapshot }))) {
        throw new ConflictError('Refresh the account before changing add-ons.');
      }
    });
  }
}
