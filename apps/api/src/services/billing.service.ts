import { Value } from '@sinclair/typebox/value';
import { billingUnits, isPlainFree } from '#lib/add-ons.ts';
import { CurrentSubscriptionStatusSchema } from '#lib/api/account.ts';
import type { Checkout } from '#lib/api/billing.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { BadGatewayError, BadRequestError, ConflictError, NotFoundError } from '#lib/errors.ts';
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

  async portal(ownerId: OwnerId) {
    if (!this.deps) {
      throw new NotFoundError();
    }
    const { polar, returnUrl } = this.deps;
    return { url: await polar.portal({ ownerId, returnUrl }) };
  }

  async checkout(input: Checkout & { ownerId: OwnerId }) {
    if (!this.deps) {
      throw new NotFoundError();
    }
    const { polar, products, returnUrl } = this.deps;
    const { ownerId, planId } = input;
    if ('addOns' in input && isPlainFree(input)) {
      throw new BadRequestError('Free accounts without add-ons do not need checkout.');
    }
    const productId = products[planId];
    if (!productId) {
      throw new NotFoundError('The Free product is not configured.');
    }
    await this.requireNewCustomer({ ownerId, polar, products });
    const url = await polar.checkout({
      ownerId,
      productId,
      returnUrl,
      ...('addOns' in input && { addOns: { ...input.addOns, units: billingUnits(input) } }),
    });
    return { url };
  }

  private async requireNewCustomer({
    ownerId,
    polar,
    products,
  }: {
    ownerId: OwnerId;
    polar: PolarRepositoryContract;
    products: PolarConfig['products'];
  }) {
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
  }
}
