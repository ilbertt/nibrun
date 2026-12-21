import { publicSchema } from '@repo/typebox-extensions';
import { Value } from '@sinclair/typebox/value';
import { Elysia } from 'elysia';
import { AccountPlanSchema } from '#lib/api/account-plan.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { AuthCaller } from '#lib/auth/caller.ts';
import { AccountPlanServicePlugin, AuthPlugin } from '#services/plugins.ts';

export const AccountPlanController = new Elysia()
  .use(AuthPlugin)
  .use(AccountPlanServicePlugin)
  .guard({ auth: { policies: [AuthCaller.RegisteredAccount] } })
  .get(
    '/account/plan',
    function getAccountPlan({ accountPlanService, user, set }) {
      set.headers['cache-control'] = 'private, no-store';
      return accountPlanService.get({ ownerId: Value.Parse(OwnerIdSchema, user.id) });
    },
    { response: publicSchema(AccountPlanSchema) },
  );
