import { type PlanId, PRICING_PLANS } from '@repo/global-constants';
import { AppIdSchema } from '@repo/protocol';
import { stringEnum } from '@repo/typebox-extensions';
import { Type } from '@sinclair/typebox';

const Count = Type.Integer({ minimum: 0 });

export const AccountPlanSchema = Type.Object({
  planId: stringEnum(Object.keys(PRICING_PLANS) as PlanId[]),
  appLimit: Type.Union([Count, Type.Null()], { description: 'Null means unlimited apps.' }),
  awakeLimit: Count,
  includedAlwaysOn: Count,
  customDomains: Type.Boolean(),
  customBuckets: Type.Boolean(),
  appGrants: Type.Array(
    Type.Object({
      appId: AppIdSchema,
      alwaysOn: Type.Boolean(),
      customDomainLimit: Count,
      memoryMib: Type.Integer({ minimum: 1 }),
    }),
  ),
});
