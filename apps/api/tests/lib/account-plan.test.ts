import { expect, test } from 'bun:test';
import { accountCapacity, selectionLimits } from '#lib/account-plan.ts';
import type { SubscriptionRow } from '#repositories/subscriptions.repository.ts';

test('included always-on slots already count toward the base awake limit', () => {
  expect(
    selectionLimits({ planId: 'hobby', addOns: { alwaysOn: 0, memoryMib: 256 }, benefits: null }),
  ).toMatchObject({ awake: 5, alwaysOn: 1 });
});

test.each([
  { status: 'active', awake: 8, alwaysOn: 4 },
  { status: 'trialing', awake: 6, alwaysOn: 2 },
  { status: 'canceled', awake: 2, alwaysOn: 1 },
] as const)(
  'only eligible always-on extras increase awake capacity: $status',
  ({ status, awake, alwaysOn }) => {
    const subscription: SubscriptionRow = {
      plan_id: 'hobby',
      status,
      polar_customer_id: 'customer',
      polar_subscription_id: 'subscription',
      current_period_end: new Date('2099-01-01'),
      cancel_at_period_end: false,
      ends_at: null,
      observed_at: new Date(),
      purchased_always_on: 2,
      purchased_memory_mib: 0,
    };
    const benefits = {
      extra_always_on: 1,
      extra_apps: 0,
      extra_custom_domains: 0,
      extra_memory_mib: 0,
    };
    expect(accountCapacity({ subscription, benefits }).limits).toMatchObject({ awake, alwaysOn });
  },
);
