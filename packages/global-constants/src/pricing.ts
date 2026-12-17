export const PRICING_PLANS = [
  { name: 'Free', monthlyUsd: 0, detail: 'One app, free forever.' },
  { name: 'Hobby', monthlyUsd: 5, detail: '5 awake at once · 1 always-on' },
  { name: 'Pro', monthlyUsd: 15, detail: '15 awake at once · 5 always-on' },
] as const;

export const ADD_ON_MONTHLY_USD = 1;

export const CUSTOM_DOMAIN_PRICING_NOTICE =
  'Custom domains are a paid feature. Request access for your app before adding a domain.';

/**
 * Kept in step by hand with the `app_lifetime_seconds` the `add_profile` trigger writes for a user
 * without an identity, in `apps/api/src/db/migrations/0053_a_stranger_gets_fifteen_minutes.sql`,
 * since the database enforces the deadline and this value is only for display.
 */
export const ANONYMOUS_APP_LIFETIME_MINUTES = 15;
