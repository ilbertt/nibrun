import { publicSchema } from '@repo/typebox-extensions';
import { BillingSchema } from '#lib/api/billing.ts';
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
  );
