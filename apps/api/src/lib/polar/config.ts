import type { PaidPlanId } from '@repo/global-constants';

const servers = {
  sandbox: 'https://sandbox-api.polar.sh',
  production: 'https://api.polar.sh',
};

export type PolarEnvironment = {
  POLAR_SERVER?: string;
  POLAR_ACCESS_TOKEN?: string;
  POLAR_WEBHOOK_SECRET?: string;
  POLAR_HOBBY_PRODUCT_ID?: string;
  POLAR_PRO_PRODUCT_ID?: string;
};

export type PolarConfig = {
  server: keyof typeof servers;
  accessToken: string;
  webhookSecret: string;
  products: Record<PaidPlanId, string>;
};

export function polarOrigin(config: PolarConfig) {
  return servers[config.server];
}

const PRODUCT_ID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function polarConfig(env: PolarEnvironment): PolarConfig | null {
  const server = env.POLAR_SERVER || 'sandbox';
  const accessToken = env.POLAR_ACCESS_TOKEN?.trim();
  const webhookSecret = env.POLAR_WEBHOOK_SECRET?.trim();
  const hobby = env.POLAR_HOBBY_PRODUCT_ID?.trim().toLowerCase();
  const pro = env.POLAR_PRO_PRODUCT_ID?.trim().toLowerCase();
  if (!(accessToken || webhookSecret || hobby || pro || env.POLAR_SERVER)) {
    return null;
  }
  if (server !== 'sandbox' && server !== 'production') {
    throw new Error('Invalid POLAR_SERVER.');
  }
  if (!accessToken || !webhookSecret || !hobby || !pro) {
    throw new Error('Incomplete Polar configuration.');
  }
  if (!PRODUCT_ID.test(hobby) || !PRODUCT_ID.test(pro) || hobby === pro) {
    throw new Error('Polar requires distinct Hobby and Pro product IDs.');
  }
  return { server, accessToken, webhookSecret, products: { hobby, pro } };
}
