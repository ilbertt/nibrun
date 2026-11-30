import { httpsUrl, stringEnum } from '@repo/typebox-extensions';
import { Type } from '@sinclair/typebox';

const strict = { additionalProperties: false } as const;

export const JwtAccessPolicySchema = Type.Object(
  {
    kind: Type.Literal('jwt', {
      description: 'Require a verified JSON Web Token for incoming HTTP requests.',
    }),
    token: Type.Object(
      {
        header: Type.String({
          description:
            'Name of the incoming HTTP header to read the caller’s token from, for example Authorization.',
          minLength: 1,
          maxLength: 256,
          pattern: "^[!#$%&'*+.^_`|~0-9A-Za-z-]+$",
        }),
        format: {
          ...stringEnum(['raw', 'bearer'] as const),
          description:
            'Use raw when the header contains the token alone, or bearer when it starts with the Bearer prefix.',
        },
      },
      strict,
    ),
    issuer: Type.String({
      description:
        'Issuer identifier from your identity provider. nibrun checks it against the token’s iss claim.',
      minLength: 1,
      maxLength: 2048,
      pattern: '\\S',
    }),
    audiences: Type.Array(Type.String({ minLength: 1, maxLength: 2048, pattern: '\\S' }), {
      description:
        'Audiences your identity provider uses for this application. nibrun checks the token’s aud claim against these identifiers.',
      minItems: 1,
      maxItems: 32,
      uniqueItems: true,
    }),
    publicKeys: Type.Object(
      {
        url: httpsUrl({
          description:
            'Public URL of the issuer’s JSON Web Key Set used to verify token signatures.',
          maxLength: 2048,
        }),
      },
      strict,
    ),
  },
  strict,
);

export const AppAccessPolicySchema = Type.Union([
  Type.Object(
    { kind: Type.Literal('public', { description: 'Allow HTTP requests without a token.' }) },
    strict,
  ),
  JwtAccessPolicySchema,
]);

export type AppAccessPolicy = typeof AppAccessPolicySchema.static;
