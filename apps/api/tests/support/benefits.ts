import type { SQL } from 'bun';
import type { OwnerId } from '#lib/api/identifiers.ts';
import type { Benefits } from '#lib/polar/benefits.ts';

export async function grant({
  sql,
  ownerId,
  benefits,
}: {
  sql: SQL;
  ownerId: OwnerId;
  benefits: Partial<Benefits>;
}) {
  await sql`INSERT INTO nibrun.polar_benefits
    (owner_id, polar_customer_id, observed_at, extra_apps, extra_memory_mib, extra_always_on, extra_custom_domains)
    VALUES (${ownerId}, COALESCE((SELECT polar_customer_id FROM nibrun.subscriptions WHERE owner_id = ${ownerId}), gen_random_uuid()),
      now(), ${benefits.extra_apps ?? 0}, ${benefits.extra_memory_mib ?? 0},
      ${benefits.extra_always_on ?? 0}, ${benefits.extra_custom_domains ?? 0})
    ON CONFLICT (owner_id) DO UPDATE SET
      extra_apps = EXCLUDED.extra_apps, extra_memory_mib = EXCLUDED.extra_memory_mib,
      extra_always_on = EXCLUDED.extra_always_on, extra_custom_domains = EXCLUDED.extra_custom_domains`;
}
