import { Type } from '@sinclair/typebox';

export const SignInProvidersResponseSchema = Type.Object({
  agentIdEnabled: Type.Boolean(),
});
