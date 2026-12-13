import { Elysia } from 'elysia';
import { AUTH_ROUTE_PATH } from '#lib/auth/paths.ts';
import { env } from '#lib/env.ts';
import { SignInProvidersResponseSchema } from '#routes/api/auth/sign-in-providers/model.ts';

export const AuthSignInProvidersController = new Elysia().get(
  `${AUTH_ROUTE_PATH}/sign-in-providers`,
  () => ({ agentIdEnabled: env.AGENTID !== undefined }),
  { response: SignInProvidersResponseSchema },
);
