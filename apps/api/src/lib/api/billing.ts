import { type PaidPlanId, PRICING_PLANS } from '@repo/global-constants';
import { stringEnum } from '@repo/typebox-extensions';
import { Type } from '@sinclair/typebox';

const paidPlans = Object.entries(PRICING_PLANS)
  .filter(([, plan]) => plan.monthlyUsd > 0)
  .map(([id]) => id) as PaidPlanId[];

export const CheckoutSchema = Type.Object(
  {
    planId: stringEnum(paidPlans),
  },
  { additionalProperties: false },
);

export const BillingSessionSchema = Type.Object({ url: Type.String() });
