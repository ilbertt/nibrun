import { isDeepStrictEqual } from 'node:util';
import type { TypedSQL } from '@ilbertt/bun-sqlgen';
import { CLOUDFLARE_ACCESS_DOMAIN_HINT } from '@repo/app-ui';
import type {
  AppHostnameKind,
  AppId,
  ComputeUsage,
  DeploymentId,
  FilesystemUsage,
  HostId,
  Hostname,
  ObjectKey,
} from '@repo/protocol';
import { type AppConfigAction, setOperationContext } from '#db/operation-context.ts';
import type { Queries } from '#db/queries.gen.ts';
import {
  APP_STATES,
  type AppActivation,
  type AppHostnameState,
  type AppName,
  type AppState,
} from '#lib/api/app.ts';
import type { DnsLabel } from '#lib/api/dns-label.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { accessColumns } from '#lib/app-access.ts';
import { type SealedConfigPatch, type StoredAppConfig, toAppConfig } from '#lib/app-config.ts';
import { CUSTOM_KIND } from '#lib/app-hostname.ts';
import { AlwaysOnLimitReachedError } from '#lib/app-quota.ts';
import { CustomBucketsDisabledError } from '#lib/custom-bucket-access.ts';
import { BadRequestError, ConflictError } from '#lib/errors.ts';
import type { OperationAttribution } from '#lib/operation-client.ts';
import type { SealedEnvironment } from '#lib/tenant-secrets.ts';
import { requiresCustomDomain } from '#lib/validate-app-access.ts';
import {
  MANAGED_VOLUME_STORAGE,
  type StoredVolumeStorage,
  type VolumeStorageDestination,
} from '#lib/volume-storage.ts';
import { AccountRepository } from '#repositories/account.repository.ts';
import type { AppHostnameRow } from '#repositories/app-hostnames.repository.ts';
import { excessMemoryApps, requireMemory } from '#repositories/memory-limits.ts';
import { alwaysOnApps, lockExistingProfile, lockProfile } from '#repositories/plan-limits.ts';
import { Repository, TEXT_ARRAY } from '#repositories/repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';

export type AppRow = Queries['SelectAppById'];

export type ExpirableAppRow = Queries['SelectExpirableApps'];

export type CreatedApp = { app: AppRow; hostnames: AppHostnameRow[] };

export type NewApp = OperationAttribution & {
  ownerId: OwnerId;
  name: AppName;
  slug: DnsLabel;
  hostname: Hostname;
  config: StoredAppConfig;
  storage?: VolumeStorageDestination | undefined;
  // How many apps without an account behind them may be live at once, platform-wide, where this
  // is one; null where the owner has an identity and the number is not theirs to count against.
  anonymousAppsAtMost: number | null;
};

/**
 * Why an app was not written, where the two answers ask different things of the caller: an owner
 * over their quota deletes an app, while a stranger refused for the platform's sake signs in or
 * waits.
 */
export type AppCreation =
  | ({ outcome: 'created' } & CreatedApp)
  | { outcome: 'over-quota' }
  | { outcome: 'at-capacity' };

/**
 * The objects a deleted app still has behind it, ready to be removed before the rows naming them
 * are.
 *
 * `artifacts` is only the keys no surviving app still names. An artifact key is the digest of the
 * bytes and nothing else, so two apps that were deployed from the same binary are two rows over
 * one object — and deleting it for the app that is going would take the binary out from under the
 * one that stays. The last of them to be deleted is the one that finds it unreferenced.
 */
export type Leftovers = { artifacts: ObjectKey[]; exports: ObjectKey[]; imports: ObjectKey[] };

type OwnedApp = { appId: AppId; ownerId: OwnerId };

/**
 * `from` is the whole of what makes one state change different from another: a teardown is not
 * something a suspend can call off, so the states an app may be moved *out of* are named by
 * whoever is asking rather than assumed here. An app in none of them is left exactly as it is.
 */
export type StateChange = OwnedApp &
  OperationAttribution & {
    state: Exclude<AppState, 'deleted'>;
    from: readonly AppState[];
  };

export type SealedAppPatch = SealedConfigPatch & {
  storage?: VolumeStorageDestination;
  name: AppName | undefined;
  activation?: AppActivation;
};

/** Everything but `deleted`, which is a host's word for a filesystem that is gone. */
export const LIVE_APP_STATES: readonly AppState[] = APP_STATES.filter(
  (state) => state !== 'deleted',
);

export abstract class AppsRepositoryContract {
  abstract create(input: NewApp): Promise<AppCreation>;
  abstract appsAllowed(input: { ownerId: OwnerId }): Promise<number | null>;
  abstract listByOwner(input: { ownerId: OwnerId }): Promise<AppRow[]>;
  abstract findById(input: OwnedApp): Promise<AppRow | null>;
  abstract recordVolumeUsage(input: {
    readings: ReadonlyMap<AppId, FilesystemUsage>;
    hostId: HostId;
  }): Promise<void>;
  abstract recordComputeUsage(input: {
    readings: ReadonlyMap<DeploymentId, ComputeUsage>;
    hostId: HostId;
  }): Promise<void>;
  abstract clearComputeUsage(input: {
    deploymentIds: readonly DeploymentId[];
    hostId: HostId;
  }): Promise<void>;
  abstract update(
    input: OwnedApp & OperationAttribution & { patch: SealedAppPatch },
  ): Promise<AppRow | null>;
  abstract updateState(input: StateChange): Promise<AppRow | null>;
  abstract stampDataInitialized(input: { appIds: readonly AppId[]; hostId: HostId }): Promise<void>;
  abstract finishDeletingVolume(input: { appId: AppId; hostId: HostId }): Promise<boolean>;
  abstract finishDeleting(input: { appId: AppId }): Promise<boolean>;
  abstract isDeletionFinishable(input: { appId: AppId }): Promise<boolean>;
  abstract listFinishableDeletions(input: { limit: number }): Promise<AppId[]>;
  abstract isOwnedBy(input: OwnedApp): Promise<boolean>;
  abstract listPurgeable(input: { limit: number }): Promise<AppId[]>;
  abstract listExpirable(input: { limit: number }): Promise<ExpirableAppRow[]>;
  abstract expirePlans(input: { limit: number }): Promise<void>;
  abstract reassign(input: { from: OwnerId; to: OwnerId }): Promise<AppId[]>;
  abstract listLeftovers(input: { appId: AppId }): Promise<Leftovers>;
  abstract purge(input: { appId: AppId }): Promise<void>;
}

export const PLATFORM_KIND: AppHostnameKind = 'platform';

const ACTIVE_STATE: AppHostnameState = 'active';

export class AppsRepository extends Repository implements AppsRepositoryContract {
  async isOwnedBy({ appId, ownerId }: OwnedApp): Promise<boolean> {
    const [row] = await this.sql.SelectAppOwnership`
      SELECT a.id
      FROM nibrun.live_apps a
      WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
    `;
    return row !== undefined;
  }

  async appsAllowed({ ownerId }: { ownerId: OwnerId }): Promise<number | null> {
    if (!(await new AccountRepository(this.sql).profile({ ownerId }))) {
      return null;
    }
    return (await new SubscriptionsRepository(this.sql).plan(ownerId)).apps;
  }

  expirePlans({ limit }: { limit: number }) {
    return new SubscriptionsRepository(this.sql).expire({ limit });
  }

  /**
   * Declined where the owner already has every app they are allowed, or where the apps strangers
   * hold between them are as many as the platform will carry — a slug already taken raises,
   * because it is a re-roll rather than an answer.
   *
   * The count and the insert are one decision, so they are one transaction and the owner's profile
   * is locked across it. Without that, requests arriving together each read the same count and
   * each find room for the app the others are making — so a quota of three is however many an
   * owner can send at once.
   *
   * The profile rather than the apps, because the rows that must not appear underneath the count
   * are the ones that do not exist yet, and an owner at none has no app of their own to lock. The
   * profile rather than `auth."user"`, because that table is better-auth's and writes its own rows
   * on every sign-in — this is nibrun's row about the same person.
   *
   * The platform-wide count has no row to lock, so it takes an advisory lock for the transaction
   * instead — after the profile's, so every stranger takes the two in the same order.
   */
  create({
    client,
    ownerId,
    name,
    slug,
    hostname,
    config,
    storage,
    anonymousAppsAtMost,
  }: NewApp): Promise<AppCreation> {
    return this.sql.begin(async (tx): Promise<AppCreation> => {
      if (!(await ownerHasRoom({ tx, ownerId }))) {
        return { outcome: 'over-quota' };
      }
      if (
        anonymousAppsAtMost !== null &&
        (await strangersHold({ tx, atLeast: anonymousAppsAtMost }))
      ) {
        return { outcome: 'at-capacity' };
      }

      await setOperationContext({ tx, client });
      const [inserted] = await tx.InsertApp`
        INSERT INTO nibrun.apps (owner_id, name, slug) VALUES (${ownerId}, ${name}, ${slug})
        RETURNING id
      `;
      if (!inserted) {
        throw new Error('Inserting into nibrun.apps returned no row.');
      }

      if (storage) {
        await requireCustomBucketPermission({ tx, ownerId });
      }
      const insertedConfig = await insertConfig({
        tx,
        appId: inserted.id,
        config,
        volumeStorage: storage && assignedStorage({ storage, appId: inserted.id }),
      });

      await insertEnvironment({
        tx,
        configId: insertedConfig.id,
        environment: config.environment,
      });

      // Active on insert: the wildcard record and the wildcard certificate already cover this
      // name, so there is nothing for it to wait for. Only a brought domain has to be proved.
      const [hostnameRow] = await tx.InsertAppHostname`
        INSERT INTO nibrun.app_hostnames (app_id, hostname, kind, state)
        VALUES (${inserted.id}, ${hostname}, ${PLATFORM_KIND}, ${ACTIVE_STATE})
        RETURNING hostname, kind, state, dcv_target, edge_errors, created_at
      `;
      if (!hostnameRow) {
        throw new Error('Inserting into nibrun.app_hostnames returned no row.');
      }

      const [app] = await tx.SelectCreatedApp`
        /* @notNull environment_names */
        SELECT a.id, a.owner_id, a.name, a.slug, a.state, a.activation, a.idle_timeout_ms, a.quota_custom_domains_max_count,
               c.access_kind, c.access_header, c.access_format, c.access_issuer, c.access_audiences,
               c.access_jwks_url,
               a.created_at, a.updated_at, a.volume_storage_migration_state,
               a.volume_storage_migration_message, a.volume_storage_migration_started_at,
               c.id AS config_id, c.http_port, c.has_extra_public_port, c.args, c.vcpu_count, c.memory_mib,
               c.health_check_path, c.health_check_interval_ms, c.health_check_timeout_ms,
               c.health_check_grace_period_ms, c.health_check_healthy_threshold,
               c.health_check_unhealthy_threshold,
               c.restart_max_restarts, c.restart_initial_backoff_ms, c.restart_max_backoff_ms,
               c.restart_backoff_factor, c.restart_reset_after_ms, c.environment_names,
               storage.volume_storage_bucket, storage.volume_storage_prefix,
               u.volume_total_bytes, u.volume_used_bytes, u.volume_measured_at,
               u.memory_total_bytes, u.memory_used_bytes, u.cpu_share, u.compute_measured_at,
               d.expires_at
        FROM nibrun.live_apps a
        JOIN LATERAL (
          SELECT * FROM nibrun.app_configs_with_environment c
          WHERE c.app_id = a.id ORDER BY c.id DESC LIMIT 1
        ) c ON true
        JOIN nibrun.app_configs storage ON storage.id = c.id
        LEFT JOIN nibrun.app_usage u ON u.app_id = a.id
        LEFT JOIN nibrun.app_deadlines d ON d.app_id = a.id
        WHERE a.id = ${inserted.id} AND a.owner_id = ${ownerId}
      `;
      if (!app) {
        throw new Error('Reading back the created app returned no row.');
      }

      return { outcome: 'created', app: await effectiveApp({ tx, app }), hostnames: [hostnameRow] };
    });
  }

  async listByOwner({ ownerId }: { ownerId: OwnerId }): Promise<AppRow[]> {
    const apps = await this.sql.SelectAppsByOwner`
      /* @notNull environment_names */
      SELECT a.id, a.owner_id, a.name, a.slug, a.state, a.activation, a.idle_timeout_ms, a.quota_custom_domains_max_count,
             c.access_kind, c.access_header, c.access_format, c.access_issuer, c.access_audiences,
             c.access_jwks_url,
             a.created_at, a.updated_at, a.volume_storage_migration_state,
             a.volume_storage_migration_message, a.volume_storage_migration_started_at,
             c.id AS config_id, c.http_port, c.has_extra_public_port, c.args, c.vcpu_count, c.memory_mib,
             c.health_check_path, c.health_check_interval_ms, c.health_check_timeout_ms,
             c.health_check_grace_period_ms, c.health_check_healthy_threshold,
             c.health_check_unhealthy_threshold,
             c.restart_max_restarts, c.restart_initial_backoff_ms, c.restart_max_backoff_ms,
             c.restart_backoff_factor, c.restart_reset_after_ms, c.environment_names,
             storage.volume_storage_bucket, storage.volume_storage_prefix,
             u.volume_total_bytes, u.volume_used_bytes, u.volume_measured_at,
             u.memory_total_bytes, u.memory_used_bytes, u.cpu_share, u.compute_measured_at,
             d.expires_at
      FROM nibrun.live_apps a
      JOIN LATERAL (
        SELECT * FROM nibrun.app_configs_with_environment c
        WHERE c.app_id = a.id ORDER BY c.id DESC LIMIT 1
      ) c ON true
      JOIN nibrun.app_configs storage ON storage.id = c.id
      LEFT JOIN nibrun.app_usage u ON u.app_id = a.id
      LEFT JOIN nibrun.app_deadlines d ON d.app_id = a.id
      WHERE a.owner_id = ${ownerId}
      ORDER BY a.created_at DESC
    `;
    const plan = await new SubscriptionsRepository(this.sql).plan(ownerId);
    return apps.map((app) => withDomainLimit({ app, included: plan.customDomains }));
  }

  /**
   * Every reading one report carried, replacing whatever was there — one host holds an app at a
   * time, so there is no second writer to lose to. `measured_at` guards the exception: a report
   * delayed behind a newer one must not put an older reading back. A row whose moment is null has
   * only ever held the other family, so there is nothing older there to protect.
   *
   * The fleet's view rather than an owner's, so there is no `ownerId` to scope on: a host reports
   * what it holds, and which owner each app belongs to is this end's to know and not the host's
   * to be asked about.
   *
   * Joined to `apps` rather than given the ids outright, so that a reading about an app that has
   * since been purged writes nothing instead of failing the report carrying it.
   *
   * Untagged for the reason `insertEnvironment` is: `sql.array` is a clause the generator blanks
   * out before it parses the statement, and `UNNEST(, , , )` is not one. The counts cross as text
   * and are cast back, because a bigint is wider than the number that carries it on the wire.
   */
  async recordVolumeUsage({
    readings,
    hostId,
  }: {
    readings: ReadonlyMap<AppId, FilesystemUsage>;
    hostId: HostId;
  }): Promise<void> {
    const taken = [...readings];
    await this.sql`
      INSERT INTO nibrun.app_usage (app_id, volume_total_bytes, volume_used_bytes,
                                    volume_measured_at)
      SELECT a.id, reading.total_bytes::bigint, reading.used_bytes::bigint,
             reading.measured_at::timestamptz
      FROM UNNEST(
        ${this.sql.array(
          taken.map(([appId]) => appId),
          TEXT_ARRAY,
        )},
        ${this.sql.array(
          taken.map(([, usage]) => String(usage.totalBytes)),
          TEXT_ARRAY,
        )},
        ${this.sql.array(
          taken.map(([, usage]) => String(usage.usedBytes)),
          TEXT_ARRAY,
        )},
        ${this.sql.array(
          taken.map(([, usage]) => usage.measuredAt),
          TEXT_ARRAY,
        )}
      ) AS reading(app_id, total_bytes, used_bytes, measured_at)
      JOIN nibrun.apps a ON a.id = reading.app_id::uuid
      JOIN nibrun.app_hosts h ON h.app_id = a.id AND h.host_id = ${hostId}
      ON CONFLICT ON CONSTRAINT app_usage_app_id_key DO UPDATE
        SET volume_total_bytes = EXCLUDED.volume_total_bytes,
            volume_used_bytes  = EXCLUDED.volume_used_bytes,
            volume_measured_at = EXCLUDED.volume_measured_at
        WHERE nibrun.app_usage.volume_measured_at IS NULL
           OR EXCLUDED.volume_measured_at > nibrun.app_usage.volume_measured_at
    `;
  }

  /**
   * The compute half of the same arrangement, written by the same report and guarded the same
   * way. Its own statement rather than more columns on the one above, because the two families
   * arrive from two exchanges with the guest and either can be missing while the other is not.
   *
   * `cpu_share` is absent from a reading that had none, which is the first one taken of a guest
   * and the first after it rebooted: a rate needs a reading behind it, and a nought written where
   * there was nothing to divide is the figure an owner would act on. It crosses as an empty
   * string rather than a null, because `sql.array` writes a JavaScript null into a text array as
   * the four characters that spell it — which Postgres then refuses to read as a number.
   */
  async recordComputeUsage({
    readings,
    hostId,
  }: {
    readings: ReadonlyMap<DeploymentId, ComputeUsage>;
    hostId: HostId;
  }): Promise<void> {
    const taken = [...readings];
    await this.sql`
      INSERT INTO nibrun.app_usage (app_id, memory_total_bytes, memory_used_bytes, cpu_share,
                                    compute_measured_at)
      SELECT a.id, reading.memory_total_bytes::bigint, reading.memory_used_bytes::bigint,
             NULLIF(reading.cpu_share, '')::double precision, reading.measured_at::timestamptz
      FROM UNNEST(
        ${this.sql.array(
          taken.map(([deploymentId]) => deploymentId),
          TEXT_ARRAY,
        )},
        ${this.sql.array(
          taken.map(([, usage]) => String(usage.memoryTotalBytes)),
          TEXT_ARRAY,
        )},
        ${this.sql.array(
          taken.map(([, usage]) => String(usage.memoryUsedBytes)),
          TEXT_ARRAY,
        )},
        ${this.sql.array(
          taken.map(([, usage]) => (usage.cpuShare === undefined ? '' : String(usage.cpuShare))),
          TEXT_ARRAY,
        )},
        ${this.sql.array(
          taken.map(([, usage]) => usage.measuredAt),
          TEXT_ARRAY,
        )}
      ) AS reading(deployment_id, memory_total_bytes, memory_used_bytes, cpu_share, measured_at)
      JOIN nibrun.app_hosts h ON h.deployment_id = reading.deployment_id::uuid
        AND h.host_id = ${hostId}
      JOIN nibrun.apps a ON a.id = h.app_id
      ON CONFLICT ON CONSTRAINT app_usage_app_id_key DO UPDATE
        SET memory_total_bytes  = EXCLUDED.memory_total_bytes,
            memory_used_bytes   = EXCLUDED.memory_used_bytes,
            cpu_share           = EXCLUDED.cpu_share,
            compute_measured_at = EXCLUDED.compute_measured_at
        WHERE nibrun.app_usage.compute_measured_at IS NULL
           OR EXCLUDED.compute_measured_at > nibrun.app_usage.compute_measured_at
    `;
  }

  /**
   * Forgets what an app was last measured spending, for one whose microVM has gone on purpose.
   *
   * Not the same as a reading that failed to arrive, which is why it is a statement of its own:
   * a guest that could not be asked this minute still has a last known figure worth keeping, and
   * one that is not there has nothing left to be the answer about. Cleared rather than zeroed —
   * nought is a reading somebody would act on, and absent is how this end writes unknown.
   *
   * The volume half is untouched: a filesystem is still there when the microVM holding it is not.
   */
  async clearComputeUsage({
    deploymentIds,
    hostId,
  }: {
    deploymentIds: readonly DeploymentId[];
    hostId: HostId;
  }): Promise<void> {
    await this.sql`
      UPDATE nibrun.app_usage
      SET memory_total_bytes = NULL, memory_used_bytes = NULL, cpu_share = NULL,
          compute_measured_at = NULL
      WHERE app_id IN (
        SELECT app_id FROM nibrun.app_hosts
        WHERE deployment_id = ANY(${this.sql.array([...deploymentIds], TEXT_ARRAY)}::uuid[])
          AND host_id = ${hostId}
      )
    `;
  }

  async findById({ appId, ownerId }: OwnedApp): Promise<AppRow | null> {
    const [app] = await this.sql.SelectAppById`
      /* @notNull environment_names */
      SELECT a.id, a.owner_id, a.name, a.slug, a.state, a.activation, a.idle_timeout_ms, a.quota_custom_domains_max_count,
             c.access_kind, c.access_header, c.access_format, c.access_issuer, c.access_audiences,
             c.access_jwks_url,
             a.created_at, a.updated_at, a.volume_storage_migration_state,
             a.volume_storage_migration_message, a.volume_storage_migration_started_at,
             c.id AS config_id, c.http_port, c.has_extra_public_port, c.args, c.vcpu_count, c.memory_mib,
             c.health_check_path, c.health_check_interval_ms, c.health_check_timeout_ms,
             c.health_check_grace_period_ms, c.health_check_healthy_threshold,
             c.health_check_unhealthy_threshold,
             c.restart_max_restarts, c.restart_initial_backoff_ms, c.restart_max_backoff_ms,
             c.restart_backoff_factor, c.restart_reset_after_ms, c.environment_names,
             storage.volume_storage_bucket, storage.volume_storage_prefix,
             u.volume_total_bytes, u.volume_used_bytes, u.volume_measured_at,
             u.memory_total_bytes, u.memory_used_bytes, u.cpu_share, u.compute_measured_at,
             d.expires_at
      FROM nibrun.live_apps a
      JOIN LATERAL (
        SELECT * FROM nibrun.app_configs_with_environment c
        WHERE c.app_id = a.id ORDER BY c.id DESC LIMIT 1
      ) c ON true
      JOIN nibrun.app_configs storage ON storage.id = c.id
      LEFT JOIN nibrun.app_usage u ON u.app_id = a.id
      LEFT JOIN nibrun.app_deadlines d ON d.app_id = a.id
      WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
    `;
    return app ? effectiveApp({ tx: this.sql, app }) : null;
  }

  /**
   * `FOR UPDATE` is what stops two concurrent patches reading the same starting config and the
   * later INSERT silently dropping the earlier one's fields — and what keeps a rename from
   * landing between the two.
   *
   * The name is written through `live_apps` rather than the table, because this is an owner's
   * write and not a state move: the view is what says which apps an owner can still name, and it
   * is updatable because it is one table under a predicate. A name already given raises — the
   * index is the rule. Written whether or not the name moved, because reconfiguring an app changes
   * the app and the new version lands in another table, so nothing else would move `updated_at`.
   */
  update({
    appId,
    ownerId,
    client,
    patch,
  }: OwnedApp & OperationAttribution & { patch: SealedAppPatch }) {
    return this.sql.begin(async (tx) => {
      if (
        (patch.activation !== undefined || patch.memoryMib !== undefined || patch.storage) &&
        !(await lockExistingProfile({ tx, ownerId }))
      ) {
        return null;
      }
      const locked = await lockAppForMutation({ tx, appId, ownerId });
      if (!locked) {
        return null;
      }

      const { activation, ...edit } = patch;
      if (
        (activation !== undefined || edit.memoryMib !== undefined) &&
        locked.state === 'deleting'
      ) {
        throw new ConflictError(
          'Cannot change activation or memory while the app is being deleted.',
        );
      }
      const change = activation === locked.activation ? undefined : activation;
      await requireCapacity({ tx, ownerId, appId, activation: change, memoryMib: edit.memoryMib });
      await patchLockedApp({ tx, appId, ownerId, client, patch: edit, activation: change });
      return await appAsChanged({ tx, appId, ownerId });
    });
  }

  /**
   * The fleet's view rather than an owner's, so there is no `ownerId` to scope on: an app is
   * deleted once the host holding its filesystem says the filesystem is gone.
   *
   * `state = 'deleting'` in the predicate rather than around it. A host reports the same volume
   * every heartbeat until desired state stops mentioning it, so this is asked many times for one
   * deletion, and what comes back says which of them was the one that finished it.
   */
  /** The app just asked for, so that an owner is told what became of it rather than to wait. */
  async isDeletionFinishable({ appId }: { appId: AppId }): Promise<boolean> {
    const rows = await this.sql.SelectFinishableDeletion`
      SELECT f.app_id FROM nibrun.finishable_deletions f WHERE f.app_id = ${appId}
    `;
    return rows.length > 0;
  }

  /**
   * The ones nobody is waiting on any more — apps left `deleting` from before a deletion could
   * finish itself. Bounded: this is asked on the way through a host report, and what it usually
   * finds is nothing.
   */
  async listFinishableDeletions({ limit }: { limit: number }): Promise<AppId[]> {
    const rows = await this.sql.SelectFinishableDeletions`
      SELECT f.app_id FROM nibrun.finishable_deletions f LIMIT ${limit}
    `;
    return rows.map((row) => row.app_id);
  }

  /**
   * The moment a host first said the filesystem exists, which is the moment it stops being
   * creatable — and after which naming an archive to create it from is a refused request.
   *
   * `IS NULL` is what makes it once and what keeps it off the `set_updated_at` trigger. A volume
   * reports `ready` on every pass, and an app whose `updated_at` moved every time a host spoke
   * would look to its owner like somebody had just changed it.
   */
  async stampDataInitialized({
    appIds,
    hostId,
  }: {
    appIds: readonly AppId[];
    hostId: HostId;
  }): Promise<void> {
    // Untagged because `sql.array` is a clause the generator blanks out before it
    // parses the statement, and there is no row type to lose — this returns nothing.
    await this.sql`
      UPDATE nibrun.apps
      SET data_initialized_at = now()
      WHERE id = ANY(${this.sql.array([...appIds], TEXT_ARRAY)}::uuid[])
        AND data_initialized_at IS NULL
        AND id IN (SELECT app_id FROM nibrun.app_hosts WHERE host_id = ${hostId})
    `;
  }

  async finishDeleting({ appId }: { appId: AppId }): Promise<boolean> {
    const rows = await this.sql.FinishDeletingApp`
      UPDATE nibrun.apps SET state = 'deleted'
      WHERE id = ${appId} AND state = 'deleting'
        AND id IN (SELECT app_id FROM nibrun.finishable_deletions)
      RETURNING id
    `;
    return rows.length > 0;
  }

  async finishDeletingVolume({
    appId,
    hostId,
  }: {
    appId: AppId;
    hostId: HostId;
  }): Promise<boolean> {
    const rows = await this.sql.FinishDeletingOwnedVolume`
      UPDATE nibrun.apps a SET state = 'deleted'
      FROM nibrun.app_hosts h
      WHERE a.id = ${appId} AND a.state = 'deleting'
        AND h.app_id = a.id AND h.host_id = ${hostId}
      RETURNING a.id
    `;
    return rows.length > 0;
  }

  /**
   * Apps whose filesystem is gone and whose binaries and bundles are not. Bounded, because this
   * is asked on the way through a host report and the answer is almost always empty — a backlog
   * is drained a batch per report rather than held open on one.
   */
  async listPurgeable({ limit }: { limit: number }): Promise<AppId[]> {
    const rows = await this.sql.SelectPurgeableApps`
      SELECT p.app_id FROM nibrun.purgeable_apps p LIMIT ${limit}
    `;
    return rows.map((row) => row.app_id);
  }

  /**
   * The owner comes with the app because the deletion is done as them: every statement moving an
   * app scopes on its owner, and this is the one deletion no owner asks for.
   */
  listExpirable({ limit }: { limit: number }): Promise<ExpirableAppRow[]> {
    return this.sql.SelectExpirableApps`
      SELECT x.app_id, x.owner_id FROM nibrun.expirable_apps x LIMIT ${limit}
    `;
  }

  /**
   * Every app one owner holds becomes another's, deleted ones included: a deleted app keeps its
   * row so its slug is never reissued, and that row names its owner with a key that refuses to
   * let the owner go — so a person being deleted must leave none behind.
   *
   * The table rather than `live_apps` for the same reason, and no `updated_at` bump beyond what
   * the trigger does: nothing about the app changed but whose it is.
   */
  async reassign({ from, to }: { from: OwnerId; to: OwnerId }): Promise<AppId[]> {
    const rows = await this.sql.ReassignApps`
      UPDATE nibrun.apps
      SET owner_id = ${to}
      WHERE owner_id = ${from}
      RETURNING id
    `;
    return rows.map((row) => row.id);
  }

  /**
   * Read while the rows still name them, so an object is only ever deleted on the strength of a
   * row that says it should be — and read as one query per kind rather than one per row, because
   * an app deployed a hundred times is a hundred rows over far fewer objects.
   */
  async listLeftovers({ appId }: { appId: AppId }): Promise<Leftovers> {
    const [artifacts, exports, imports] = await Promise.all([
      this.sql.SelectUnsharedArtifactKeys`
        /* @notNull object_key */
        SELECT DISTINCT ar.object_key
        FROM nibrun.artifacts ar
        WHERE ar.app_id = ${appId}
          -- An upload that never completed named no object, so there is nothing of it to remove.
          AND ar.object_key IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM nibrun.artifacts other
            WHERE other.object_key = ar.object_key AND other.app_id <> ${appId}
          )
      `,
      this.sql.SelectExportKeysByApp`
        SELECT e.object_key FROM nibrun.exports e WHERE e.app_id = ${appId}
      `,
      // No `DISTINCT` and no shared-key check, unlike the artifacts above: a key here is one row's
      // and no other's, which is what not content-addressing them buys.
      this.sql.SelectImportKeysByApp`
        /* @notNull object_key */
        SELECT im.object_key
        FROM nibrun.imports im
        WHERE im.app_id = ${appId} AND im.object_key IS NOT NULL
      `,
    ]);
    return {
      artifacts: artifacts.map((row) => row.object_key),
      exports: exports.map((row) => row.object_key),
      imports: imports.map((row) => row.object_key),
    };
  }

  /**
   * Every row of the app's that names an object, in the order the foreign keys allow: exports and
   * deployments both point at artifacts with `ON DELETE RESTRICT`, so the artifact rows are last.
   * The app row itself stays — the slug must never be handed to a second app.
   *
   * A deployment made to replay an older one points at it, and one statement takes both: a
   * rollback only ever names a deployment of the same app, so there is no row left behind to
   * restrict the delete.
   *
   * One transaction, so an app is never half purged: what a second pass finds is either all of
   * this still to do or none of it.
   */
  purge({ appId }: { appId: AppId }): Promise<void> {
    return this.sql.begin(async (tx) => {
      await tx.DeleteExportsByApp`DELETE FROM nibrun.exports WHERE app_id = ${appId}`;
      await tx.DeleteDeploymentsByApp`DELETE FROM nibrun.deployments WHERE app_id = ${appId}`;
      await tx.DeleteImportsByApp`DELETE FROM nibrun.imports WHERE app_id = ${appId}`;
      await tx.DeleteArtifactsByApp`DELETE FROM nibrun.artifacts WHERE app_id = ${appId}`;
      await tx.DeleteAppUsageByApp`DELETE FROM nibrun.app_usage WHERE app_id = ${appId}`;
    });
  }

  updateState({ appId, ownerId, state, from, client }: StateChange) {
    return this.sql.begin(async (tx) => {
      if (state === 'active' && !(await lockExistingProfile({ tx, ownerId }))) {
        return null;
      }
      const locked = await lockAppForMutation({ tx, appId, ownerId });
      if (!locked || !from.includes(locked.state)) {
        return null;
      }
      if (locked.state === state) {
        return await appAsChanged({ tx, appId, ownerId });
      }
      if (state === 'active') {
        await assertCanResume({ tx, ownerId, appId });
      }
      await setOperationContext({ tx, client });
      await tx.UpdateAppState`
        UPDATE nibrun.apps SET state = ${state}
        WHERE id = ${appId} AND owner_id = ${ownerId}
      `;
      return await appAsChanged({ tx, appId, ownerId });
    });
  }
}

async function assertCanResume({ tx, ownerId, appId }: OwnedApp & { tx: TypedSQL<Queries> }) {
  const { apps, extraMemoryMib } = await new SubscriptionsRepository(tx).plan(ownerId);
  if (
    (await excessMemoryApps({ tx, ownerId, extraMemoryMib })).some((row) => row.app_id === appId)
  ) {
    throw new ConflictError('Reduce memory and redeploy or add capacity before resuming this app.');
  }
  if (apps === null) {
    return;
  }
  const [excess] = await tx.SelectExcessApp`
    SELECT app_id FROM nibrun.excess_apps(${ownerId}, ${apps}) WHERE app_id = ${appId}
  `;
  if (excess) {
    throw new ConflictError(
      'This app exceeds your plan limit. Upgrade or remove another app to resume it.',
    );
  }
}

function assignedStorage({
  appId,
  storage,
}: {
  appId: AppId;
  storage: VolumeStorageDestination;
}): StoredVolumeStorage {
  return { ...storage, volume_storage_prefix: `apps/${appId}` };
}

async function insertConfig({
  tx,
  appId,
  config,
  volumeStorage = MANAGED_VOLUME_STORAGE,
}: {
  tx: TypedSQL<Queries>;
  appId: AppId;
  config: Omit<StoredAppConfig, 'environment'>;
  volumeStorage: StoredVolumeStorage | undefined;
}) {
  const columns = accessColumns(config.access);
  const audiences = columns.access_audiences && tx.array(columns.access_audiences, TEXT_ARRAY);

  const [inserted] = await tx.InsertAppConfig`
    /* @notNull id */
    INSERT INTO nibrun.app_configs (
      access_kind, access_header, access_format, access_issuer, access_audiences, access_jwks_url,
      app_id, http_port, has_extra_public_port, args, vcpu_count, memory_mib,
      health_check_path, health_check_interval_ms, health_check_timeout_ms,
      health_check_grace_period_ms, health_check_healthy_threshold,
      health_check_unhealthy_threshold,
      restart_max_restarts, restart_initial_backoff_ms, restart_max_backoff_ms,
      restart_backoff_factor, restart_reset_after_ms,
      volume_storage_endpoint, volume_storage_bucket, volume_storage_prefix,
      volume_storage_region, volume_storage_auth_kind, volume_storage_access_key_id,
      volume_storage_secret_access_key, volume_storage_session_token,
      volume_storage_encryption_password
    )
    VALUES (
      ${columns.access_kind}, ${columns.access_header}, ${columns.access_format}, ${columns.access_issuer},
      ${audiences}, ${columns.access_jwks_url},
      ${appId}, ${config.httpPort}, ${config.hasExtraPublicPort},
      ${tx.array(config.args, TEXT_ARRAY)},
      ${config.resources.vcpuCount}, ${config.resources.memoryMib},
      ${config.healthCheck.path ?? null}, ${config.healthCheck.intervalMs},
      ${config.healthCheck.timeoutMs}, ${config.healthCheck.gracePeriodMs},
      ${config.healthCheck.healthyThreshold}, ${config.healthCheck.unhealthyThreshold},
      ${config.restartPolicy.maxRestarts}, ${config.restartPolicy.initialBackoffMs},
      ${config.restartPolicy.maxBackoffMs}, ${config.restartPolicy.backoffFactor},
      ${config.restartPolicy.resetAfterMs},
      ${volumeStorage.volume_storage_endpoint}, ${volumeStorage.volume_storage_bucket}, rtrim(${volumeStorage.volume_storage_prefix}::text, '/'),
      ${volumeStorage.volume_storage_region}, ${volumeStorage.volume_storage_auth_kind}, ${volumeStorage.volume_storage_access_key_id},
      ${volumeStorage.volume_storage_secret_access_key}, ${volumeStorage.volume_storage_session_token},
      ${volumeStorage.volume_storage_encryption_password}
    )
    RETURNING id
  `;
  if (!inserted) {
    throw new Error('Inserting into nibrun.app_configs returned no row.');
  }

  return inserted;
}

async function requireCustomBucketPermission({
  tx,
  ownerId,
}: {
  tx: TypedSQL<Queries>;
  ownerId: OwnerId;
}) {
  const [profile] = await tx.SelectCustomBucketPermission`
    SELECT feature_custom_buckets_allowed FROM nibrun.profiles WHERE owner_id = ${ownerId} FOR SHARE
  `;
  if (!profile?.feature_custom_buckets_allowed) {
    throw new CustomBucketsDisabledError();
  }
}

async function requireAssignableVolume({
  tx,
  appId,
  ownerId,
}: OwnedApp & { tx: TypedSQL<Queries> }) {
  await requireCustomBucketPermission({ tx, ownerId });
  const [app] = await tx.SelectBucketAssignmentState`
    SELECT a.state, c.volume_storage_bucket,
           (a.data_initialized_at IS NULL AND d.initial_data_import_id IS NOT NULL) AS importing,
           EXISTS (SELECT 1 FROM nibrun.exports e WHERE e.app_id = a.id AND e.state IN ('pending', 'preparing')) AS exporting
    FROM nibrun.apps a
    LEFT JOIN nibrun.latest_app_deployments latest ON latest.app_id = a.id
    LEFT JOIN nibrun.deployments d ON d.id = latest.deployment_id
    LEFT JOIN nibrun.app_configs c ON c.id = d.config_id
    WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
  `;
  if (!app || app.state === 'deleting' || app.volume_storage_bucket !== null) {
    throw new ConflictError(
      'A custom bucket can only be assigned to a live app using managed storage.',
    );
  }
  if (app.exporting || app.importing) {
    throw new ConflictError('Wait for the current data transfer before assigning a custom bucket.');
  }
}

async function requireCapacity({
  tx,
  ownerId,
  appId,
  activation,
  memoryMib,
}: OwnedApp & {
  tx: TypedSQL<Queries>;
  activation: AppActivation | undefined;
  memoryMib: number | undefined;
}) {
  if (activation !== 'always' && memoryMib === undefined) {
    return;
  }
  const plan = await new SubscriptionsRepository(tx).plan(ownerId);
  if (activation === 'always' && (await alwaysOnApps({ tx, ownerId })).length >= plan.alwaysOn) {
    throw new AlwaysOnLimitReachedError();
  }
  if (memoryMib !== undefined) {
    await requireMemory({ tx, ownerId, appId, extraMemoryMib: plan.extraMemoryMib, memoryMib });
  }
}

export async function patchLockedApp({
  tx,
  appId,
  ownerId,
  client,
  activation,
  patch: { name, storage, ...config },
}: OwnedApp &
  OperationAttribution & {
    tx: TypedSQL<Queries>;
    patch: Omit<SealedAppPatch, 'activation'>;
    activation: AppActivation | undefined;
  }) {
  if (
    name === undefined &&
    activation === undefined &&
    !storage &&
    Object.keys(config).length === 0
  ) {
    return;
  }
  if (storage) {
    await requireAssignableVolume({ tx, appId, ownerId });
  }
  const configAction =
    storage || Object.keys(config).length > 0
      ? await appendConfigVersion({
          tx,
          appId,
          patch: config,
          storage: storage && assignedStorage({ storage, appId }),
        })
      : undefined;
  await setOperationContext({
    tx,
    client,
    configAction: activation === undefined ? configAction : 'app.updated',
  });

  await tx.TouchApp`
    UPDATE nibrun.live_apps a
    SET name = COALESCE(${name ?? null}, a.name),
        activation = COALESCE(${activation ?? null}, a.activation)
    WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
  `;
}

/**
 * A patch appends a version rather than editing one, and the newest version is the live one, so
 * the write is a single INSERT — under the row lock `update` holds, which is what keeps two of
 * these from each reading the same starting config.
 */
export async function appendConfigVersion({
  tx,
  appId,
  patch,
  storage,
}: {
  tx: TypedSQL<Queries>;
  appId: AppId;
  patch: SealedConfigPatch;
  storage: StoredVolumeStorage | undefined;
}): Promise<AppConfigAction | undefined> {
  const needsDomain = requiresCustomDomain(patch.access);
  const [current] = await tx.SelectCurrentAppConfig`
    /* @notNull environment_names */
    SELECT EXISTS (
             SELECT 1 FROM nibrun.app_hostnames h
             WHERE ${needsDomain} AND h.app_id = c.app_id AND h.kind = ${CUSTOM_KIND}
             LIMIT 1 FOR KEY SHARE
           ) AS has_custom_domain,
           c.access_kind, c.access_header, c.access_format, c.access_issuer, c.access_audiences, c.access_jwks_url,
           c.id, c.http_port, c.has_extra_public_port, c.args, c.vcpu_count, c.memory_mib,
           c.health_check_path, c.health_check_interval_ms, c.health_check_timeout_ms,
           c.health_check_grace_period_ms, c.health_check_healthy_threshold,
           c.health_check_unhealthy_threshold,
           c.restart_max_restarts, c.restart_initial_backoff_ms, c.restart_max_backoff_ms,
           c.restart_backoff_factor, c.restart_reset_after_ms, c.environment_names,
           s.volume_storage_endpoint, s.volume_storage_bucket, s.volume_storage_prefix,
           s.volume_storage_region, s.volume_storage_auth_kind, s.volume_storage_access_key_id,
           s.volume_storage_secret_access_key, s.volume_storage_session_token,
           s.volume_storage_encryption_password
    FROM nibrun.app_configs_with_environment c
    JOIN nibrun.app_configs s ON s.id = c.id
    WHERE c.app_id = ${appId}
    ORDER BY c.id DESC
    LIMIT 1
  `;
  if (!current) {
    throw new Error('An app exists with no config.');
  }

  const previous = toAppConfig(current);
  if (
    needsDomain &&
    !current.has_custom_domain &&
    !isDeepStrictEqual(previous.access, patch.access)
  ) {
    throw new BadRequestError(CLOUDFLARE_ACCESS_DOMAIN_HINT);
  }
  const { environment: environmentPatch, memoryMib, ...runtimePatch } = patch;
  const config = {
    ...previous,
    ...runtimePatch,
    resources: { ...previous.resources, memoryMib: memoryMib ?? previous.resources.memoryMib },
  };
  const inserted = await insertConfig({ tx, appId, config, volumeStorage: storage ?? current });

  // Everything the patch said nothing about, which is every variable there is when it said
  // nothing at all. A name it sets or removes is left out of the copy: one row per name per
  // version, and for a name it sets that row is the one inserted below.
  const environment = environmentPatch ?? { set: {}, removed: [] };
  const edited = new Set([...Object.keys(environment.set), ...environment.removed]);
  await carryEnvironmentForward({
    tx,
    fromConfigId: current.id,
    toConfigId: inserted.id,
    names: current.environment_names.filter((name) => !edited.has(name)),
  });
  await insertEnvironment({ tx, configId: inserted.id, environment: environment.set });
  if (storage || !isDeepStrictEqual(previous, config)) {
    return 'app.updated';
  }
  if (
    Object.keys(environment.set).length > 0 ||
    environment.removed.some((name) => current.environment_names.includes(name))
  ) {
    return 'app.environment.updated';
  }
  return undefined;
}

export async function lockApp({
  tx,
  appId,
  ownerId,
}: {
  tx: TypedSQL<Queries>;
  appId: AppId;
  ownerId: OwnerId;
}) {
  const [app] = await tx.SelectAppForUpdate`
    SELECT a.id, a.state, a.activation, a.volume_storage_migration_state, a.volume_storage_migration_started_at,
           a.volume_storage_migration_host_id
    FROM nibrun.apps a
    WHERE a.id = ${appId} AND a.owner_id = ${ownerId} AND a.state <> 'deleted'
    FOR UPDATE
  `;
  return app;
}

export async function lockAppForMutation(input: Parameters<typeof lockApp>[0]) {
  const app = await lockApp(input);
  if (app?.volume_storage_migration_state === 'pending') {
    throw new ConflictError('Cannot change this app while its storage migration is pending.');
  }
  return app;
}

/**
 * Whether the owner may hold another app, with their profile locked for the transaction — the
 * lock every other decision in the same transaction is taken behind.
 *
 * A second statement rather than a CTE holding the lock, which parses and reads better: a
 * statement's snapshot is taken before it blocks, so a merged query counts apps as they were
 * before the transaction it waited for committed — six through a quota of three.
 */
async function ownerHasRoom({
  tx,
  ownerId,
}: {
  tx: TypedSQL<Queries>;
  ownerId: OwnerId;
}): Promise<boolean> {
  await lockProfile({ tx, ownerId });
  const { apps } = await new SubscriptionsRepository(tx).plan(ownerId);
  if (apps === null) {
    return true;
  }
  const [held] = await tx.SelectAppsHeld`
    /* @notNull apps_held */
    SELECT count(*)::int AS apps_held FROM nibrun.live_apps WHERE owner_id = ${ownerId}
  `;
  if (!held) {
    throw new Error('Counting apps returned no row.');
  }
  return held.apps_held < apps;
}

/**
 * Whether the apps strangers hold between them have reached a number, counted under a lock the
 * transaction keeps: the count has no row of its own to lock, and two strangers counting at once
 * would otherwise each find the place the other is taking.
 *
 * What strangers hold is what has a deadline — the apps that will go on their own.
 */
async function strangersHold({
  tx,
  atLeast,
}: {
  tx: TypedSQL<Queries>;
  atLeast: number;
}): Promise<boolean> {
  // The generator has no relation to infer the advisory lock's return type from.
  await tx`SELECT pg_advisory_xact_lock(hashtext('nibrun.anonymous_apps'))`;
  const [strangers] = await tx.SelectAnonymousAppsHeld`
    /* @notNull held */
    SELECT count(*)::int AS held
    FROM nibrun.live_apps a
    JOIN nibrun.app_deadlines d ON d.app_id = a.id
  `;
  if (!strangers) {
    throw new Error('Counting the apps strangers hold returned no row.');
  }
  return strangers.held >= atLeast;
}

/**
 * The app as the transaction that just changed it can see it, which is what it now is.
 *
 * A row that changed and cannot be read back is an app with no config version, which nothing can
 * produce: raised rather than returned as `null`, because a caller reading that `null` as "nothing
 * changed" would report a change that did happen as one that was refused.
 */
async function appAsChanged({
  tx,
  appId,
  ownerId,
}: {
  tx: TypedSQL<Queries>;
  appId: AppId;
  ownerId: OwnerId;
}): Promise<AppRow> {
  const [app] = await tx.SelectAppAsChanged`
    /* @notNull environment_names */
    SELECT a.id, a.owner_id, a.name, a.slug, a.state, a.activation, a.idle_timeout_ms, a.quota_custom_domains_max_count,
           c.access_kind, c.access_header, c.access_format, c.access_issuer, c.access_audiences,
           c.access_jwks_url,
           a.created_at, a.updated_at, a.volume_storage_migration_state,
           a.volume_storage_migration_message, a.volume_storage_migration_started_at,
           c.id AS config_id, c.http_port, c.has_extra_public_port, c.args, c.vcpu_count, c.memory_mib,
           c.health_check_path, c.health_check_interval_ms, c.health_check_timeout_ms,
           c.health_check_grace_period_ms, c.health_check_healthy_threshold,
           c.health_check_unhealthy_threshold,
           c.restart_max_restarts, c.restart_initial_backoff_ms, c.restart_max_backoff_ms,
           c.restart_backoff_factor, c.restart_reset_after_ms, c.environment_names,
           storage.volume_storage_bucket, storage.volume_storage_prefix,
           u.volume_total_bytes, u.volume_used_bytes, u.volume_measured_at,
           u.memory_total_bytes, u.memory_used_bytes, u.cpu_share, u.compute_measured_at,
           d.expires_at
    FROM nibrun.live_apps a
    JOIN LATERAL (
      SELECT * FROM nibrun.app_configs_with_environment c
      WHERE c.app_id = a.id ORDER BY c.id DESC LIMIT 1
    ) c ON true
    JOIN nibrun.app_configs storage ON storage.id = c.id
    LEFT JOIN nibrun.app_usage u ON u.app_id = a.id
    LEFT JOIN nibrun.app_deadlines d ON d.app_id = a.id
    WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
  `;
  if (!app) {
    throw new Error(`app ${appId} changed and has no config version to read it back with`);
  }
  return effectiveApp({ tx, app });
}

function withDomainLimit({ app, included }: { app: AppRow; included: number }): AppRow {
  return {
    ...app,
    quota_custom_domains_max_count: Math.max(app.quota_custom_domains_max_count, included),
  };
}

async function effectiveApp({ tx, app }: { tx: TypedSQL<Queries>; app: AppRow }) {
  const plan = await new SubscriptionsRepository(tx).plan(app.owner_id);
  return withDomainLimit({ app, included: plan.customDomains });
}

/**
 * The variables a new config version inherits from the one before it, copied rather than read and
 * rewritten: the api has no reason to open a value it is only carrying forward, so the ciphertext
 * never leaves the database.
 *
 * Untagged for the reason the insert below is.
 */
async function carryEnvironmentForward({
  tx,
  fromConfigId,
  toConfigId,
  names,
}: {
  tx: TypedSQL<Queries>;
  fromConfigId: string;
  toConfigId: string;
  names: readonly string[];
}): Promise<void> {
  if (names.length === 0) {
    return;
  }

  await tx`
    INSERT INTO nibrun.app_config_environment (config_id, name, value)
    SELECT ${toConfigId}, e.name, e.value
    FROM nibrun.app_config_environment e
    WHERE e.config_id = ${fromConfigId} AND e.name = ANY(${tx.array([...names], TEXT_ARRAY)})
  `;
}

/**
 * One statement rather than one per variable: an environment is small, but a round trip each is
 * still a round trip inside the transaction that is holding the app's row.
 *
 * Nothing is written for an app that sets none, which is what keeps an empty environment from
 * being a statement with no rows to insert.
 */
async function insertEnvironment({
  tx,
  configId,
  environment,
}: {
  tx: TypedSQL<Queries>;
  configId: string;
  environment: SealedEnvironment;
}): Promise<void> {
  const names = Object.keys(environment);
  if (names.length === 0) {
    return;
  }

  // Untagged deliberately: `sql.array` is a clause the generator blanks out before it parses the
  // statement, and `UNNEST(, )` is not a statement. Naming a query is what opts it into
  // generation, so this opts out — there is no row type to lose, the insert returns none.
  //
  // The arrays are `sql.array` rather than plain ones because a bare JS array is serialised as a
  // comma-joined list, which Postgres reads as one malformed array literal rather than as many
  // values.
  await tx`
    INSERT INTO nibrun.app_config_environment (config_id, name, value)
    SELECT ${configId}, pair.name, pair.value
    FROM UNNEST(
      ${tx.array(names, TEXT_ARRAY)},
      ${tx.array(
        names.map((name) => environment[name] ?? ''),
        TEXT_ARRAY,
      )}
    ) AS pair(name, value)
  `;
}
