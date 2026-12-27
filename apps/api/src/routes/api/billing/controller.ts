import { publicSchema } from '@repo/typebox-extensions';
import { StatusMap, t } from 'elysia';
import { BillingPatchSchema, BillingProjectionSchema, BillingSchema } from '#lib/api/billing.ts';
import { billingSession } from '#routes/api/billing/session.ts';
import { AccountServicePlugin } from '#services/plugins.ts';

export const BillingController = billingSession()
  .use(AccountServicePlugin)
  .get(
    '/billing',
    function getBilling({ ownerId, accountService }) {
      return accountService.billing(ownerId);
    },
    { response: publicSchema(BillingSchema) },
  )
  .patch(
    '/billing',
    async function patchBilling({ ownerId, body, billingChangesService, status }) {
      const projection = await billingChangesService.patch({ ownerId, change: body });
      return projection ?? status(StatusMap['No Content'], undefined);
    },
    {
      body: publicSchema(BillingPatchSchema),
      query: t.Object({}, { additionalProperties: false }),
      response: {
        [StatusMap.OK]: publicSchema(BillingProjectionSchema),
        [StatusMap['No Content']]: t.Void(),
      },
    },
  );
