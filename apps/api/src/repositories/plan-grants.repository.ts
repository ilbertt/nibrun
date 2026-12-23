import { DEFAULT_INSTANCE_RESOURCES } from '@repo/api-constants';
import type { Queries } from '#db/queries.gen.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { Repository } from '#repositories/repository.ts';

export abstract class PlanGrantsRepositoryContract {
  abstract allocations(input: { ownerId: OwnerId }): Promise<Queries['SelectPlanAllocations'][]>;
  abstract profile(input: { ownerId: OwnerId }): Promise<Queries['SelectPlanProfile'] | null>;
  abstract apps(input: { ownerId: OwnerId }): Promise<Queries['SelectAppGrants'][]>;
}

export class PlanGrantsRepository extends Repository implements PlanGrantsRepositoryContract {
  allocations({ ownerId }: { ownerId: OwnerId }) {
    return this.sql.SelectPlanAllocations`
      SELECT id FROM nibrun.apps
      WHERE owner_id = ${ownerId} AND state IN ('active', 'suspended')
        AND plan_always_on_since IS NOT NULL
      ORDER BY plan_always_on_since, id
    `;
  }

  async profile({ ownerId }: { ownerId: OwnerId }) {
    const [row] = await this.sql.SelectPlanProfile`
      SELECT quota_apps_max_count, feature_custom_buckets_allowed
      FROM nibrun.profiles WHERE owner_id = ${ownerId}
    `;
    return row ?? null;
  }

  apps({ ownerId }: { ownerId: OwnerId }) {
    return this.sql.SelectAppGrants`
      /* @notNull memory_mib */
      SELECT a.id, a.activation, a.plan_always_on_since, a.quota_custom_domains_max_count, c.memory_mib
      FROM nibrun.apps a
      JOIN LATERAL (
        SELECT memory_mib FROM nibrun.app_configs
        WHERE app_id = a.id ORDER BY id DESC LIMIT 1
      ) c ON true
      WHERE a.owner_id = ${ownerId} AND a.state <> 'deleted'
        AND ((a.activation = 'always' AND a.plan_always_on_since IS NULL) OR a.quota_custom_domains_max_count > 0
             OR c.memory_mib > ${DEFAULT_INSTANCE_RESOURCES.memoryMib})
      ORDER BY a.id
    `;
  }
}
