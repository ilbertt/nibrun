import type { PolarConfig } from '#lib/polar/config.ts';

const SECRET_BYTES = 32;

export const sandbox: PolarConfig = {
  server: 'sandbox',
  accessToken: 'test-token',
  webhookSecret: `whsec_${Buffer.alloc(SECRET_BYTES, 1).toString('base64')}`,
  products: { hobby: crypto.randomUUID(), pro: crypto.randomUUID() },
};
