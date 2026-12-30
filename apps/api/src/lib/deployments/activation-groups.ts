import {
  type ActivationGroupId,
  ActivationGroupIdSchema,
  type DesiredActivationGroup,
  type DesiredInstance,
} from '@repo/protocol';
import { Value } from '@sinclair/typebox/value';
import type { Queries } from '#db/queries.gen.ts';
import { accountCapacity } from '#lib/account-plan.ts';

export function groupDesiredInstances({
  instances,
  rows,
}: {
  instances: DesiredInstance[];
  rows: Queries['SelectDesiredActivationGroups'][];
}) {
  const byApp = new Map(rows.map((row) => [row.app_id, row]));
  const groups = new Map<ActivationGroupId, DesiredActivationGroup>();
  const pinned = new Map<ActivationGroupId, number>();
  const members = instances.map((instance) => {
    if (instance.desiredState === 'stopped') {
      return instance;
    }
    const row = byApp.get(instance.appId);
    if (!row) {
      throw new Error('Missing activation group for desired instance.');
    }
    const id = Value.Parse(ActivationGroupIdSchema, row.group_id);
    let group = groups.get(id);
    if (!group) {
      const { limits } = accountCapacity({ subscription: row, benefits: row });
      group = { id, maxActive: limits.awake, eviction: { kind: 'lru' } };
      groups.set(id, group);
    }
    if (instance.desiredState === 'running') {
      // Expiry can precede the sweep that releases excess pins. Nibrunner rejects the entire
      // host revision if the limit falls below the number of desired-running members.
      const count = (pinned.get(id) ?? 0) + 1;
      pinned.set(id, count);
      group.maxActive = Math.max(group.maxActive, count);
    }
    return { ...instance, activationGroup: id };
  });
  return { instances: members, activationGroups: [...groups.values()] };
}
