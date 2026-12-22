import { publicSchema } from '@repo/typebox-extensions';
import { Value } from '@sinclair/typebox/value';
import { Elysia } from 'elysia';
import { AccountSchema } from '#lib/api/account.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { AuthCaller } from '#lib/auth/caller.ts';
import { AccountServicePlugin, AuthPlugin } from '#services/plugins.ts';

export const AccountController = new Elysia()
  .use(AuthPlugin)
  .use(AccountServicePlugin)
  .guard({ auth: { policies: [AuthCaller.RegisteredAccount] } })
  .get(
    '/account',
    function getAccount({ accountService, user, set }) {
      set.headers['cache-control'] = 'private, no-store';
      return accountService.get({ ownerId: Value.Parse(OwnerIdSchema, user.id) });
    },
    { response: publicSchema(AccountSchema) },
  );
