import type { Environment } from '@polar-sh/sdk/2026-10';
import type { PaidPlanId } from '@repo/global-constants';

export type PolarEnvironment = {
  POLAR_SERVER?: string;
  POLAR_ACCESS_TOKEN?: string;
  POLAR_WEBHOOK_SECRET?: string;
  POLAR_FREE_PRODUCT_ID?: string;
  POLAR_HOBBY_PRODUCT_ID?: string;
  POLAR_PRO_PRODUCT_ID?: string;
};

export type PolarConfig = {
  server: Environment;
  accessToken: string;
  webhookSecret: string;
  products: Record<PaidPlanId, string> & { free?: string };
};

const PRODUCT_ID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function polarConfig(env: PolarEnvironment): PolarConfig | null {
  const server = env.POLAR_SERVER || 'sandbox';
  const accessToken = env.POLAR_ACCESS_TOKEN?.trim();
  const webhookSecret = env.POLAR_WEBHOOK_SECRET?.trim();
  const free = env.POLAR_FREE_PRODUCT_ID?.trim().toLowerCase();
  const hobby = env.POLAR_HOBBY_PRODUCT_ID?.trim().toLowerCase();
  const pro = env.POLAR_PRO_PRODUCT_ID?.trim().toLowerCase();
  if (!(accessToken || webhookSecret || free || hobby || pro || env.POLAR_SERVER)) {
    return null;
  }
  if (server !== 'sandbox' && server !== 'production') {
    throw new Error('Invalid POLAR_SERVER.');
  }
  if (!accessToken || !webhookSecret || !hobby || !pro) {
    throw new Error('Incomplete Polar configuration.');
  }
  const products = { hobby, pro, ...(free && { free }) };
  const ids = Object.values(products);
  if (ids.some((id) => !PRODUCT_ID.test(id)) || new Set(ids).size !== ids.length) {
    throw new Error('Polar requires distinct product UUIDs.');
  }
  return { server, accessToken, webhookSecret, products };
}
