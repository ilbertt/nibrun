import { Value } from '@sinclair/typebox/value';
import { Elysia } from 'elysia';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { AuthCaller } from '#lib/auth/caller.ts';
import { ForbiddenError } from '#lib/errors.ts';
import { AuthPlugin, BillingServicePlugin } from '#services/plugins.ts';

export function billingSession() {
  return new Elysia()
    .use(AuthPlugin)
    .use(BillingServicePlugin)
    .guard({ auth: { policies: [AuthCaller.RegisteredAccount] } })
    .resolve(({ request, set, user, billingOrigin }) => {
      if (
        request.method !== 'GET' &&
        request.headers.has('cookie') &&
        request.headers.get('origin') !== billingOrigin
      ) {
        throw new ForbiddenError();
      }
      set.headers['cache-control'] = 'private, no-store';
      return { ownerId: Value.Parse(OwnerIdSchema, user.id) };
    });
}
