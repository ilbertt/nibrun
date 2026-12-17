export const PRICING_PLANS = [
  { name: 'Free', monthlyUsd: 0, apps: '1 app, free forever', alwaysOn: 0 },
  { name: 'Hobby', monthlyUsd: 5, apps: 'Unlimited apps, 5 awake at a time', alwaysOn: 1 },
  { name: 'Pro', monthlyUsd: 15, apps: 'Unlimited apps, 15 awake at a time', alwaysOn: 5 },
] as const;

export const CUSTOM_DOMAIN_PRICING_NOTICE =
  'Custom domains are a paid feature. Request access for your app before adding a domain.';

/**
 * Kept in step by hand with the `app_lifetime_seconds` the `add_profile` trigger writes for a user
 * without an identity, in `apps/api/src/db/migrations/0053_a_stranger_gets_fifteen_minutes.sql`,
 * since the database enforces the deadline and this value is only for display.
 */
export const ANONYMOUS_APP_LIFETIME_MINUTES = 15;
