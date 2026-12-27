import type { PaidPlanId } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import { monthlyPrice } from '#lib/add-ons.ts';
import { CurrentSubscriptionStatusSchema } from '#lib/api/account.ts';
import type { BillingSelection } from '#lib/api/billing.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { BadGatewayError, ConflictError, NotFoundError } from '#lib/errors.ts';
import type { PolarConfig } from '#lib/polar/config.ts';
import type { PolarRepositoryContract } from '#repositories/polar.repository.ts';
import { Service } from '#services/service.ts';

export class BillingService extends Service {
  constructor(
    private readonly deps: {
      polar: PolarRepositoryContract;
      products: PolarConfig['products'];
      returnUrl: string;
    } | null,
  ) {
    super();
  }

  preview(selection: BillingSelection) {
    return monthlyPrice(selection);
  }

  async portal(ownerId: OwnerId) {
    if (!this.deps) {
      throw new NotFoundError();
    }
    const { polar, returnUrl } = this.deps;
    return { url: await polar.portal({ ownerId, returnUrl }) };
  }

  async checkout({ ownerId, planId }: { ownerId: OwnerId; planId: PaidPlanId }) {
    if (!this.deps) {
      throw new NotFoundError();
    }
    const { polar, products, returnUrl } = this.deps;
    for await (const subscription of polar.subscriptions(ownerId)) {
      if (subscription.customer.external_id !== ownerId) {
        throw new BadGatewayError('Polar customer mismatch.');
      }
      if (
        Object.values(products).includes(subscription.product_id) &&
        (Value.Check(CurrentSubscriptionStatusSchema, subscription.status) ||
          subscription.status === 'past_due' ||
          subscription.status === 'paused')
      ) {
        throw new ConflictError('Manage your existing subscription in the billing portal.');
      }
    }
    return { url: await polar.checkout({ ownerId, productId: products[planId], returnUrl }) };
  }
}
