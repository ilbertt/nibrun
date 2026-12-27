import { Value } from '@sinclair/typebox/value';
import { addOnCount, monthlyPrice } from '#lib/add-ons.ts';
import { CurrentSubscriptionStatusSchema } from '#lib/api/account.ts';
import type { BillingSelection, Checkout } from '#lib/api/billing.ts';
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

  async checkout(input: Checkout & { ownerId: OwnerId }) {
    if (!this.deps) {
      throw new NotFoundError();
    }
    const { polar, products, returnUrl } = this.deps;
    const { ownerId, planId } = input;
    const addOns = 'addOns' in input ? input.addOns : undefined;
    const quantity = addOns ? addOnCount(addOns) : 0;
    if (planId === 'free' && !quantity) {
      throw new BadRequestError('Free accounts without add-ons do not need checkout.');
    }
    const productId = products[planId];
    if (!productId) {
      throw new NotFoundError('Add-on-only checkout is not configured.');
    }
    await this.requireNewCustomer({ ownerId, polar, products });
    const units = quantity + (planId === 'free' ? 0 : 1);
    const url = await polar.checkout({
      ownerId,
      productId,
      returnUrl,
      ...(addOns && quantity ? { addOns: { ...addOns, units } } : {}),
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
