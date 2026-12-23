import type { PricingPlan } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import type { IProfilesColumns } from '#db/queries.gen.ts';
import { CurrentSubscriptionStatusSchema } from '#lib/api/account.ts';
import type { SubscriptionRow } from '#repositories/subscriptions.repository.ts';

export function appLimit({
  plan,
  profile,
}: {
  plan: PricingPlan;
  profile: Pick<IProfilesColumns, 'apps_limit_override'>;
}) {
  return plan.apps === null ? null : (profile.apps_limit_override ?? plan.apps);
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
