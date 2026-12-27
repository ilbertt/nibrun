import { PRICING_PLANS } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import { CurrentSubscriptionStatusSchema } from '#lib/api/account.ts';
import type { Benefits } from '#lib/polar/benefits.ts';
import type { SubscriptionRow } from '#repositories/subscriptions.repository.ts';

export function accountCapacity({
  subscription,
  benefits,
}: {
  subscription: SubscriptionRow | null;
  benefits: Benefits | null;
}) {
  const billing = currentBilling(subscription);
  const plan = PRICING_PLANS[billing.planId];
  const paid = billing.subscription && subscription?.status === 'active' ? subscription : null;
  const purchased = {
    alwaysOn: paid?.purchased_always_on ?? 0,
    memoryMib: paid?.purchased_memory_mib ?? 0,
  };
  const complimentary = {
    alwaysOn: benefits?.extra_always_on ?? 0,
    memoryMib: benefits?.extra_memory_mib ?? 0,
  };
  const limits = {
    apps: plan.apps === null ? null : plan.apps + (benefits?.extra_apps ?? 0),
    awake: plan.awake,
    alwaysOn: plan.alwaysOn + complimentary.alwaysOn + purchased.alwaysOn,
    customDomains: plan.customDomains + (benefits?.extra_custom_domains ?? 0),
    extraMemoryMib: complimentary.memoryMib + purchased.memoryMib,
  };
  return { billing, limits, purchased, complimentary };
}

export function currentBilling(subscription: SubscriptionRow | null) {
  const now = Date.now();
  if (
    !subscription ||
    !Value.Check(CurrentSubscriptionStatusSchema, subscription.status) ||
    subscription.current_period_end.getTime() <= now ||
    (subscription.ends_at && subscription.ends_at.getTime() <= now)
  ) {
    return { planId: 'free', subscription: null } as const;
  }
  return {
    planId: subscription.plan_id,
    subscription: {
      status: subscription.status,
      currentPeriodEnd: subscription.current_period_end.toISOString(),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
    },
  };
}
