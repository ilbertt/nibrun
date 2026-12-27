import type { PlanId } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import { billingUnits, isPlainFree } from '#lib/add-ons.ts';
import { type AddOns, AddOnsSchema } from '#lib/api/billing.ts';
import { BadGatewayError } from '#lib/errors.ts';
import type { PolarSubscription } from '#repositories/polar.repository.ts';
import type { SubscriptionRow } from '#repositories/subscriptions.repository.ts';

const ALWAYS_ON = 'nibrun_always_on';
const MEMORY = 'nibrun_memory_mib';

export function purchaseMetadata({ alwaysOn, memoryMib }: AddOns) {
  return { [ALWAYS_ON]: alwaysOn, [MEMORY]: memoryMib };
}

export function purchasedAddOns({
  selected,
  planId,
  previous,
}: {
  selected: PolarSubscription;
  planId: PlanId;
  previous: SubscriptionRow | null;
}): AddOns {
  const { metadata, units } = selected;
  const addOns = { alwaysOn: metadata?.[ALWAYS_ON], memoryMib: metadata?.[MEMORY] };
  if (
    Value.Check(AddOnsSchema, addOns) &&
    billingUnits({ planId, addOns }) === units &&
    !isPlainFree({ planId, addOns })
  ) {
    return addOns;
  }
  // Metadata may arrive before the invoice succeeds. Only a matching quantity pays for the new mix.
  if (previous?.polar_subscription_id === selected.id && previous.plan_id === planId) {
    const saved = {
      alwaysOn: previous.purchased_always_on,
      memoryMib: previous.purchased_memory_mib,
    };
    if (billingUnits({ planId, addOns: saved }) === units || selected.status !== 'active') {
      return saved;
    }
  }
  if (planId !== 'free' && (units == null || units === 1)) {
    return { alwaysOn: 0, memoryMib: 0 };
  }
  throw new BadGatewayError('Polar quantity does not match the purchased add-ons.');
}
