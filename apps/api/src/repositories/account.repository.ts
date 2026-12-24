import { DEFAULT_INSTANCE_RESOURCES } from '@repo/api-constants';
import type { Queries } from '#db/queries.gen.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { Repository } from '#repositories/repository.ts';

export abstract class AccountRepositoryContract {
  abstract profile(input: { ownerId: OwnerId }): Promise<Queries['SelectPlanProfile'] | null>;
  abstract allocations(input: { ownerId: OwnerId }): Promise<Queries['SelectAppAllocations'][]>;
}

export class AccountRepository extends Repository implements AccountRepositoryContract {
  async profile({ ownerId }: { ownerId: OwnerId }) {
    const [row] = await this.sql.SelectPlanProfile`
      SELECT quota_apps_max_count, feature_custom_buckets_allowed
      FROM nibrun.profiles WHERE owner_id = ${ownerId}
    `;
    return row ?? null;
  }

  allocations({ ownerId }: { ownerId: OwnerId }) {
    return this.sql.SelectAppAllocations`
      /* @notNull memory_mib */
      SELECT a.id, a.activation, COALESCE(c.memory_mib, ${DEFAULT_INSTANCE_RESOURCES.memoryMib}::integer) AS memory_mib
      FROM nibrun.apps a
      LEFT JOIN LATERAL (
        SELECT memory_mib FROM nibrun.app_configs
        WHERE app_id = a.id ORDER BY id DESC LIMIT 1
      ) c ON true
      WHERE a.owner_id = ${ownerId} AND a.state IN ('active', 'suspended')
        AND (a.activation = 'always' OR c.memory_mib > ${DEFAULT_INSTANCE_RESOURCES.memoryMib})
      ORDER BY a.created_at, a.id
    `;
  }
}
