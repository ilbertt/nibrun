import { Webhook } from 'standardwebhooks';
import type { PolarConfig } from '#lib/polar/config.ts';

const SECRET_BYTES = 32;

export const sandbox: PolarConfig = {
  server: 'sandbox',
  accessToken: 'test-token',
  webhookSecret: `whsec_${Buffer.alloc(SECRET_BYTES, 1).toString('base64')}`,
  products: { hobby: crypto.randomUUID(), pro: crypto.randomUUID() },
};

const MS_PER_SECOND = 1000;

export function signedHeaders({
  body,
  timestamp = new Date(),
  id = crypto.randomUUID(),
}: {
  body: string;
  timestamp?: Date;
  id?: string;
}) {
  return {
    'webhook-id': id,
    'webhook-timestamp': String(Math.floor(timestamp.getTime() / MS_PER_SECOND)),
    'webhook-signature': new Webhook(sandbox.webhookSecret).sign(id, timestamp, body),
  };
}
