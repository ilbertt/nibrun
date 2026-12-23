import { publicSchema } from '@repo/typebox-extensions';
import { BillingSessionSchema } from '#lib/api/billing.ts';
import { billingSession } from '#routes/api/billing/session.ts';

export const BillingPortalController = billingSession().post(
  '/billing/portal',
  function portal({ ownerId, billingService }) {
    return billingService.portal(ownerId);
  },
  { response: publicSchema(BillingSessionSchema) },
);
