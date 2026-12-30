import { PRICING_PLANS } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import { CurrentSubscriptionStatusSchema } from '#lib/api/account.ts';
import { type BillingSelection, RecoveryStatusSchema } from '#lib/api/billing.ts';
import type { Benefits } from '#lib/polar/benefits.ts';
import type { SubscriptionRow } from '#repositories/subscriptions.repository.ts';

type CapacitySubscription = Pick<
  SubscriptionRow,
  | 'plan_id'
  | 'status'
  | 'current_period_end'
  | 'ends_at'
  | 'cancel_at_period_end'
  | 'purchased_always_on'
  | 'purchased_memory_mib'
>;

type LeftJoined<Row> = { [K in keyof Row]: Row[K] | null };

export function accountCapacity({
  subscription,
  benefits,
}: {
  subscription: LeftJoined<CapacitySubscription> | null;
  benefits: LeftJoined<Benefits> | null;
}) {
  const billing = currentBilling(subscription);
  const paid = billing.subscription && subscription?.status === 'active' ? subscription : null;
  const purchased = {
    alwaysOn: paid?.purchased_always_on ?? 0,
    memoryMib: paid?.purchased_memory_mib ?? 0,
  };
  const complimentary = {
    alwaysOn: benefits?.extra_always_on ?? 0,
    memoryMib: benefits?.extra_memory_mib ?? 0,
  };
  const limits = selectionLimits({ planId: billing.planId, addOns: purchased, benefits });
  const status = subscription?.status;
  const recoveryStatus = Value.Check(RecoveryStatusSchema, status) ? status : null;
  return { billing, limits, purchased, complimentary, recoveryStatus };
}

export function selectionLimits({
  planId,
  addOns,
  benefits,
}: BillingSelection & { benefits: LeftJoined<Benefits> | null }) {
  const plan = PRICING_PLANS[planId];
  const extraApps = benefits?.extra_apps ?? 0;
  const apps = plan.apps === null ? null : plan.apps + extraApps;
  const extraAlwaysOn = (benefits?.extra_always_on ?? 0) + addOns.alwaysOn;
  return {
    apps,
    awake: apps ?? plan.awake + extraApps + extraAlwaysOn,
    alwaysOn: plan.alwaysOn + extraAlwaysOn,
    customDomains: plan.customDomains + (benefits?.extra_custom_domains ?? 0),
    extraMemoryMib: (benefits?.extra_memory_mib ?? 0) + addOns.memoryMib,
  };
}

export function currentBilling(subscription: LeftJoined<CapacitySubscription> | null) {
  const now = Date.now();
  if (
    !subscription?.plan_id ||
    !subscription.current_period_end ||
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
      cancelAtPeriodEnd: subscription.cancel_at_period_end ?? false,
    },
  };
}
