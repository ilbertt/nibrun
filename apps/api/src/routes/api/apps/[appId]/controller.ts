import { AppIdSchema } from '@repo/protocol';
import { publicSchema } from '@repo/typebox-extensions';
import { Value } from '@sinclair/typebox/value';
import { Elysia, StatusMap } from 'elysia';
import { AppPatchSchema } from '#lib/api/app.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { AuthCaller } from '#lib/auth/caller.ts';
import {
  AppForbiddenResponseSchema,
  AppPatchConflictSchema,
  AppResponseSchema,
} from '#routes/api/apps/model.ts';
import { AppsServicePlugin, AuthPlugin, loggerPlugin } from '#services/plugins.ts';

export const AppsAppIdController = new Elysia()
  .use(loggerPlugin('appsAppIdController'))
  .use(AuthPlugin)
  .use(AppsServicePlugin)
  .get(
    '/apps/:appId',
    async ({ appsService, params, user, status }) => {
      const app = await appsService.get({
        appId: Value.Parse(AppIdSchema, params.appId),
        ownerId: Value.Parse(OwnerIdSchema, user.id),
      });
      return status(StatusMap.OK, app);
    },
    {
      auth: { policies: [AuthCaller.AnonymousAccount, AuthCaller.RegisteredAccount] },
      response: { [StatusMap.OK]: publicSchema(AppResponseSchema) },
    },
  )
  .patch(
    '/apps/:appId',
    async ({ operationClient, appsService, params, body: bodyInput, user, status }) => {
      const body = Value.Parse(AppPatchSchema, bodyInput);
      const app = await appsService.update({
        client: operationClient,
        appId: Value.Parse(AppIdSchema, params.appId),
        ownerId: Value.Parse(OwnerIdSchema, user.id),
        patch: body,
      });
      return status(StatusMap.OK, app);
    },
    {
      auth: { policies: [AuthCaller.RegisteredAccount] },
      body: publicSchema(AppPatchSchema),
      response: {
        [StatusMap.OK]: publicSchema(AppResponseSchema),
        [StatusMap.Forbidden]: publicSchema(AppForbiddenResponseSchema),
        [StatusMap.Conflict]: publicSchema(AppPatchConflictSchema),
      },
    },
  )
  // Accepted rather than No Content: the app is marked for teardown and the agent does the
  // rest, so the state it comes back in is the whole answer.
  .delete(
    '/apps/:appId',
    async ({ operationClient, appsService, params, user, status }) => {
      const app = await appsService.delete({
        client: operationClient,
        appId: Value.Parse(AppIdSchema, params.appId),
        ownerId: Value.Parse(OwnerIdSchema, user.id),
      });
      return status(StatusMap.Accepted, app);
    },
    {
      auth: { policies: [AuthCaller.AnonymousAccount, AuthCaller.RegisteredAccount] },
      response: { [StatusMap.Accepted]: publicSchema(AppResponseSchema) },
    },
  );
