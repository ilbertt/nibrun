import { expect, test } from 'bun:test';
import { Value } from '@sinclair/typebox/value';
import { monthlyPrice } from '#lib/add-ons.ts';
import { BillingSelectionSchema } from '#lib/api/billing.ts';

test('one always-on slot and two memory blocks add three dollars to each monthly plan', () => {
  const addOns = { alwaysOn: 1, memoryMib: 512 };
  for (const { planId, baseMonthlyUsd, monthlyUsd } of [
    { planId: 'free', baseMonthlyUsd: 0, monthlyUsd: 3 },
    { planId: 'hobby', baseMonthlyUsd: 5, monthlyUsd: 8 },
    { planId: 'pro', baseMonthlyUsd: 15, monthlyUsd: 18 },
  ] as const) {
    expect(monthlyPrice({ planId, addOns })).toEqual({
      planId,
      addOns,
      baseMonthlyUsd,
      addOnsMonthlyUsd: 3,
      monthlyUsd,
    });
  }
});

test('a selection rejects partial RAM blocks, invalid counts and client-supplied prices', () => {
  const selection = { planId: 'hobby', addOns: { alwaysOn: 0, memoryMib: 0 } };
  for (const body of [
    { ...selection, addOns: { alwaysOn: 0, memoryMib: 128 } },
    { ...selection, addOns: { alwaysOn: -1, memoryMib: 0 } },
    { ...selection, addOns: { alwaysOn: 1.5, memoryMib: 0 } },
    { ...selection, monthlyUsd: 0 },
  ]) {
    expect(Value.Check(BillingSelectionSchema, body)).toBe(false);
  }
});
