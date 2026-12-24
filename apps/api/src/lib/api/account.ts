import { type PlanId, PRICING_PLANS } from '@repo/global-constants';
import { AppIdSchema } from '@repo/protocol';
import { stringEnum } from '@repo/typebox-extensions';
import { Type } from '@sinclair/typebox';

const Count = Type.Integer({ minimum: 0 });

export const CURRENT_SUBSCRIPTION_STATUSES = ['active', 'trialing'] as const;
export const CurrentSubscriptionStatusSchema = stringEnum(CURRENT_SUBSCRIPTION_STATUSES);

export const AccountSchema = Type.Object({
  billing: Type.Object({
    planId: stringEnum(Object.keys(PRICING_PLANS) as PlanId[]),
    subscription: Type.Union([
      Type.Object({
        status: CurrentSubscriptionStatusSchema,
        currentPeriodEnd: Type.String({ format: 'date-time' }),
        cancelAtPeriodEnd: Type.Boolean(),
      }),
      Type.Null(),
    ]),
  }),
  limits: Type.Object({
    apps: Type.Union([Count, Type.Null()], { description: 'Null means unlimited apps.' }),
    awake: Count,
    alwaysOn: Count,
    customDomains: Count,
    extraMemoryMib: Count,
  }),
  features: Type.Object({
    customDomains: Type.Boolean(),
    customBuckets: Type.Boolean(),
  }),
  allocations: Type.Array(
    Type.Object({
      appId: AppIdSchema,
      alwaysOn: Type.Boolean(),
      memoryMib: Type.Integer({ minimum: 1 }),
    }),
  ),
});
