import { AppIdSchema } from '@repo/protocol';
import { publicSchema } from '@repo/typebox-extensions';
import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import { Elysia } from 'elysia';
import { AppActivationSchema } from '#lib/api/app.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { AuthCaller } from '#lib/auth/caller.ts';
import { ActivationServicePlugin, AuthPlugin } from '#services/plugins.ts';

const Activation = publicSchema(
  Type.Object({ activation: AppActivationSchema }, { additionalProperties: false }),
);

export const AppsAppIdActivationController = new Elysia()
  .use(AuthPlugin)
  .use(ActivationServicePlugin)
  .guard({ auth: { policies: [AuthCaller.RegisteredAccount] } })
  .put(
    '/apps/:appId/activation',
    function setActivation({ activationService, params, body, user, operationClient }) {
      return activationService.set({
        client: operationClient,
        appId: Value.Parse(AppIdSchema, params.appId),
        ownerId: Value.Parse(OwnerIdSchema, user.id),
        activation: body.activation,
      });
    },
    { body: Activation, response: Activation },
  );
