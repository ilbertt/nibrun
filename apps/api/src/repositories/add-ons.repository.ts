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
};

type Change = {
  ownerId: OwnerId;
  confirm: (state: PurchaseState) => Promise<SubscriptionRow>;
};

export abstract class AddOnsRepositoryContract {
  abstract change(input: Change): Promise<void>;
}

export class AddOnsRepository extends Repository implements AddOnsRepositoryContract {
  async change({ ownerId, confirm }: Change) {
    await this.sql.begin(async (tx) => {
      // Allocations and webhook refreshes take this same lock. Neither can consume a slot
      // between checking a downgrade and confirming it with the provider.
      await lockProfile({ tx, ownerId });
      const repo = new SubscriptionsRepository(tx);
      const subscription = await repo.findByOwner({ ownerId });
      if (!subscription) {
        throw new ConflictError('Start a subscription through checkout first.');
      }
      const snapshot = await confirm({
        subscription,
        benefits: await repo.benefits(ownerId),
        allocations: await new AccountRepository(tx).allocations({ ownerId }),
      });
      if (!(await repo.save({ ownerId, snapshot }))) {
        throw new ConflictError('Refresh the account before changing add-ons.');
      }
    });
  }
}
