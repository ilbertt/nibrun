import { ADD_ON_MONTHLY_USD, PRICING_PLANS } from '@repo/global-constants';
import type { AddOns, BillingSelection } from '#lib/api/billing.ts';
import { MEMORY_UNIT_MIB } from '#lib/polar/benefits.ts';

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
