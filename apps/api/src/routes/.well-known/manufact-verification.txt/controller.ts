import { Elysia } from 'elysia';

const MANUFACT_VERIFICATION = 'manufact-verification=ef46446f7674fef01ef9d21f5249426e27a28da7';

export const WellKnownManufactVerificationController = new Elysia().get(
  '/.well-known/manufact-verification.txt',
  () =>
    new Response(MANUFACT_VERIFICATION, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    }),
  { detail: { hide: true } },
);
