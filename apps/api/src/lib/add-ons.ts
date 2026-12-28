import { DEFAULT_INSTANCE_RESOURCES } from '@repo/api-constants';
import { ADD_ON_MONTHLY_USD, PRICING_PLANS } from '@repo/global-constants';
import type { AddOns, BillingSelection } from '#lib/api/billing.ts';
import { MEMORY_UNIT_MIB } from '#lib/polar/benefits.ts';
import type { AccountRepositoryContract } from '#repositories/account.repository.ts';

export function allocatedCapacity(
  apps: Awaited<ReturnType<AccountRepositoryContract['allocations']>>,
) {
  let alwaysOn = 0;
  let memoryMib = 0;
  for (const app of apps) {
    if (app.activation === 'always') {
      alwaysOn++;
    }
    memoryMib += Math.max(0, app.memory_mib - DEFAULT_INSTANCE_RESOURCES.memoryMib);
  }
  return { alwaysOn, memoryMib };
}

export function addOnCount({ alwaysOn, memoryMib }: AddOns) {
  return alwaysOn + memoryMib / MEMORY_UNIT_MIB;
}

export function billingUnits({ addOns }: BillingSelection) {
  return 1 + addOnCount(addOns);
}

export function isPlainFree({ planId, addOns }: BillingSelection) {
  return planId === 'free' && addOnCount(addOns) === 0;
}

export function monthlyPrice(selection: BillingSelection) {
  const baseMonthlyUsd = PRICING_PLANS[selection.planId].monthlyUsd;
  const addOnsMonthlyUsd = addOnCount(selection.addOns) * ADD_ON_MONTHLY_USD;
  return {
    ...selection,
    baseMonthlyUsd,
    addOnsMonthlyUsd,
    monthlyUsd: baseMonthlyUsd + addOnsMonthlyUsd,
  };
}
