export type PlanId = 'free' | 'hobby' | 'pro';
export type PaidPlanId = Exclude<PlanId, 'free'>;

export type PricingPlan = {
  id: PlanId;
  name: string;
  monthlyUsd: number;
  apps: number | null;
  awake: number;
  alwaysOn: number;
  customDomains: boolean;
};

export const PRICING_PLANS: readonly PricingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    monthlyUsd: 0,
    apps: 1,
    awake: 1,
    alwaysOn: 0,
    customDomains: false,
  },
  {
    id: 'hobby',
    name: 'Hobby',
    monthlyUsd: 5,
    apps: null,
    awake: 5,
    alwaysOn: 1,
    customDomains: true,
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyUsd: 15,
    apps: null,
    awake: 15,
    alwaysOn: 5,
    customDomains: true,
  },
];

export function getPricingPlan(id: PlanId): PricingPlan {
  const plan = PRICING_PLANS.find((entry) => entry.id === id);
  if (!plan) {
    throw new Error(`Missing pricing plan: ${id}`);
  }
  return plan;
}

export const ADD_ON_MONTHLY_USD = 1;

export const CUSTOM_DOMAIN_PRICING_NOTICE =
  'Custom domains are a paid feature. Request access for your app before adding a domain.';

/**
 * Kept in step by hand with the `app_lifetime_seconds` the `add_profile` trigger writes for a user
 * without an identity, in `apps/api/src/db/migrations/0053_a_stranger_gets_fifteen_minutes.sql`,
 * since the database enforces the deadline and this value is only for display.
 */
export const ANONYMOUS_APP_LIFETIME_MINUTES = 15;
