import type { IPolarBenefitsColumns } from '#db/queries.gen.ts';
import { BadGatewayError } from '#lib/errors.ts';
import type { PolarGrant } from '#repositories/polar.repository.ts';

export type Benefits = Pick<
  IPolarBenefitsColumns,
  'extra_apps' | 'extra_always_on' | 'extra_custom_domains' | 'extra_memory_mib'
>;

export const MEMORY_UNIT_MIB = 256;
const MAX_TOTAL = 1_000_000;

export function benefitTotals(grants: Iterable<PolarGrant>): Benefits {
  const totals: Benefits = {
    extra_apps: 0,
    extra_always_on: 0,
    extra_custom_domains: 0,
    extra_memory_mib: 0,
  };
  const counted = new Set<string>();
  for (const grant of grants) {
    if (
      grant.benefit.type !== 'feature_flag' ||
      grant.customer.type !== 'individual' ||
      !grant.manually_granted_at ||
      grant.member_id != null ||
      counted.has(grant.benefit_id)
    ) {
      continue;
    }
    counted.add(grant.benefit_id);
    const metadata = grant.benefit.metadata;
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      throw new BadGatewayError('Invalid Polar benefit metadata.');
    }
    addCapacity({ totals, metadata });
  }
  return totals;
}

function addCapacity({
  totals,
  metadata,
}: {
  totals: Benefits;
  metadata: PolarGrant['benefit']['metadata'];
}) {
  for (const key of Object.keys(totals) as (keyof Benefits)[]) {
    const amount = metadata[key];
    if (amount === undefined) {
      continue;
    }
    if (
      typeof amount !== 'number' ||
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      totals[key] + amount > MAX_TOTAL ||
      (key === 'extra_memory_mib' && amount % MEMORY_UNIT_MIB !== 0)
    ) {
      throw new BadGatewayError('Invalid Polar capacity.');
    }
    totals[key] += amount;
  }
}
