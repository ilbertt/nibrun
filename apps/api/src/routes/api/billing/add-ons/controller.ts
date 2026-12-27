import { publicSchema } from '@repo/typebox-extensions';
import { StatusMap, t } from 'elysia';
import { AddOnChangeSchema } from '#lib/api/billing.ts';
import { billingSession } from '#routes/api/billing/session.ts';

export const BillingAddOnsController = billingSession().put(
  '/billing/add-ons',
  async function replace({ ownerId, body, addOnsService, status }) {
    await addOnsService.replace({ ownerId, change: body });
    return status(StatusMap['No Content'], undefined);
  },
  { body: publicSchema(AddOnChangeSchema), response: { [StatusMap['No Content']]: t.Void() } },
);
