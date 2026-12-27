import { publicSchema } from '@repo/typebox-extensions';
import { BillingPreviewSchema, BillingSelectionSchema } from '#lib/api/billing.ts';
import { billingSession } from '#routes/api/billing/session.ts';

export const BillingPreviewController = billingSession().post(
  '/billing/preview',
  function preview({ body, billingService }) {
    return billingService.preview(body);
  },
  { body: publicSchema(BillingSelectionSchema), response: publicSchema(BillingPreviewSchema) },
);
