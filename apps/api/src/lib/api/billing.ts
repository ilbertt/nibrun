import { type PaidPlanId, type PlanId, PRICING_PLANS } from '@repo/global-constants';
import { stringEnum } from '@repo/typebox-extensions';
import { Type } from '@sinclair/typebox';
import { MEMORY_UNIT_MIB } from '#lib/polar/benefits.ts';

const MAX_ADD_ONS = 1000;
export const AddOnsSchema = Type.Object(
  {
    alwaysOn: Type.Integer({ minimum: 0, maximum: MAX_ADD_ONS }),
    memoryMib: Type.Integer({
      minimum: 0,
      maximum: MAX_ADD_ONS * MEMORY_UNIT_MIB,
      multipleOf: MEMORY_UNIT_MIB,
    }),
  },
  { additionalProperties: false },
);
export type AddOns = typeof AddOnsSchema.static;

export const BillingSelectionSchema = Type.Object(
  {
    planId: stringEnum(Object.keys(PRICING_PLANS) as PlanId[]),
    addOns: AddOnsSchema,
  },
  { additionalProperties: false },
);
export type BillingSelection = typeof BillingSelectionSchema.static;

export const AddOnChangeSchema = Type.Object(
  {
    ...BillingSelectionSchema.properties,
    expected: AddOnsSchema,
    monthlyUsd: Type.Integer({
      minimum: 0,
      description: 'Confirm the recurring subtotal from the billing preview.',
    }),
  },
  { additionalProperties: false },
);
export type AddOnChange = typeof AddOnChangeSchema.static;

export const BillingPreviewSchema = Type.Object({
  ...BillingSelectionSchema.properties,
  baseMonthlyUsd: Type.Integer({ minimum: 0 }),
  addOnsMonthlyUsd: Type.Integer({ minimum: 0 }),
  monthlyUsd: Type.Integer({
    minimum: 0,
    description:
      'Recurring subtotal before tax, discounts and any mid-cycle proration. Not the amount due today.',
  }),
});

const paidPlans = Object.entries(PRICING_PLANS)
  .filter(([, plan]) => plan.monthlyUsd > 0)
  .map(([id]) => id) as PaidPlanId[];

export const CheckoutSchema = Type.Union([
  Type.Object({ planId: stringEnum(paidPlans) }, { additionalProperties: false }),
  BillingSelectionSchema,
]);

export type Checkout = typeof CheckoutSchema.static;

export const BillingSessionSchema = Type.Object({ url: Type.String() });
