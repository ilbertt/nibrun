import type { PaidPlanId } from '@repo/global-constants';
import type { SQL } from 'bun';
import type { OwnerId } from '#lib/api/identifiers.ts';

export async function subscribe({
  sql,
  ownerId,
  plan,
  status = 'active',
}: {
  sql: SQL;
  ownerId: OwnerId;
  plan: PaidPlanId;
  status?: 'active' | 'trialing';
}) {
  await sql`INSERT INTO nibrun.subscriptions
    (owner_id, polar_customer_id, polar_subscription_id, plan_id, status,
     current_period_end, cancel_at_period_end, observed_at)
    VALUES (${ownerId}, gen_random_uuid(), gen_random_uuid(), ${plan}, ${status},
      now() + interval '1 month', false, now())`;
}
