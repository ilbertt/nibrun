import { publicSchema } from '@repo/typebox-extensions';
import { Value } from '@sinclair/typebox/value';
import { Elysia } from 'elysia';
import { BillingSessionSchema, CheckoutSchema } from '#lib/api/billing.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { AuthCaller } from '#lib/auth/caller.ts';
import { ForbiddenError } from '#lib/errors.ts';
import { AuthPlugin, BillingServicePlugin } from '#services/plugins.ts';

export const BillingCheckoutController = new Elysia()
  .use(AuthPlugin)
  .use(BillingServicePlugin)
  .guard({ auth: { policies: [AuthCaller.RegisteredAccount] } })
  .post(
    '/billing/checkout',
    function checkout({ user, body, set, request, billingService, billingOrigin }) {
      if (request.headers.has('cookie') && request.headers.get('origin') !== billingOrigin) {
        throw new ForbiddenError();
      }
      set.headers['cache-control'] = 'private, no-store';
      return billingService.checkout({
        ownerId: Value.Parse(OwnerIdSchema, user.id),
        planId: body.planId,
      });
    },
    { body: publicSchema(CheckoutSchema), response: publicSchema(BillingSessionSchema) },
  );
