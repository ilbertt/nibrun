import { t } from 'elysia';

export const InspectImageQuerySchema = t.Object(
  { reference: t.String({ minLength: 1, maxLength: 512 }) },
  { additionalProperties: false },
);

export const InspectImageResponseSchema = t.Object({
  reference: t.String(),
  program: t.String(),
  args: t.Array(t.String()),
  workingDirectory: t.String(),
  httpPort: t.Optional(t.Integer({ minimum: 1, maximum: 65535 })),
});
