import { type PaidPlanId, type PlanId, PRICING_PLANS } from '@repo/global-constants';
import { stringEnum } from '@repo/typebox-extensions';
import { Type } from '@sinclair/typebox';
import { AccountSchema } from '#lib/api/account.ts';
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

const patch = {
  planId: Type.Optional(BillingSelectionSchema.properties.planId),
  addOns: Type.Optional(
    Type.Partial(AddOnsSchema, { minProperties: 1, additionalProperties: false }),
  ),
};
export const BillingPatchSchema = Type.Union([
  Type.Object({ ...patch, preview: Type.Literal(true) }, { additionalProperties: false }),
  Type.Object(
    {
      ...patch,
      preview: Type.Optional(Type.Literal(false)),
      expected: BillingSelectionSchema,
      monthlyUsd: Type.Integer({
        minimum: 0,
        description: 'Confirm the recurring subtotal before tax or proration.',
      }),
    },
    { additionalProperties: false },
  ),
]);
export type BillingPatch = typeof BillingPatchSchema.static;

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

export const RecoveryStatusSchema = stringEnum(['past_due', 'paused'] as const);

export const BillingSchema = Type.Object({
  ...BillingPreviewSchema.properties,
  subscription: AccountSchema.properties.billing.properties.subscription,
  recoveryStatus: Type.Union([RecoveryStatusSchema, Type.Null()]),
  limits: AccountSchema.properties.limits,
});

export const BillingProjectionSchema = Type.Object({
  ...BillingPreviewSchema.properties,
  expected: BillingSelectionSchema,
  limits: AccountSchema.properties.limits,
  checkoutRequired: Type.Boolean(),
  cancelAtPeriodEnd: Type.Boolean(),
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
