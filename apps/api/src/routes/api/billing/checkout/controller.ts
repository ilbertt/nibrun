import { publicSchema } from '@repo/typebox-extensions';
import { BillingSessionSchema, CheckoutSchema } from '#lib/api/billing.ts';
import { billingSession } from '#routes/api/billing/session.ts';

export const BillingCheckoutController = billingSession().post(
  '/billing/checkout',
  function checkout({ ownerId, body, billingService }) {
    return billingService.checkout({ ownerId, planId: body.planId });
  },
  { body: publicSchema(CheckoutSchema), response: publicSchema(BillingSessionSchema) },
);
