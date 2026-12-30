import type { TypedSQL, TypedTransactionSQL } from '@ilbertt/bun-sqlgen';
import type {
  HostDesiredState,
  HostId,
  HostReportedState,
  HostState,
  SecretString,
  Timestamp,
} from '@repo/protocol';
import { TimestampSchema } from '@repo/protocol';
import { Value } from '@sinclair/typebox/value';
import type { Queries } from '#db/queries.gen.ts';
import { AgentSessions } from '#lib/agent/sessions.ts';
import { groupDesiredInstances } from '#lib/deployments/activation-groups.ts';
import {
  environmentByDeployment,
  hostnamesByApp,
  toDesiredInstance,
  toDesiredVolume,
} from '#lib/deployments/desired-state.ts';
import { environmentByExport, toDesiredExport } from '#lib/exports/desired-state.ts';
import type { TenantSecretsKey } from '#lib/tenant-secrets.ts';
import { Repository } from '#repositories/repository.ts';

export type HostObservation = {
  hostId: HostId;
  reportedAt: Timestamp;
  state: HostState;
};

type DesiredStateInput = {
  hostId: HostId;
  retainedDeploymentsPerApp: number;
  includeActivationGroups?: boolean;
};

export abstract class AgentRepositoryContract {
  abstract registerHost(input: { originId: string }): Promise<HostId | undefined>;
  abstract hostForIdentity(input: { identity: string }): Promise<HostId | undefined>;
  abstract saveSession(input: {
    sessionToken: SecretString;
    hostId: HostId;
    expiresAt: Date;
  }): Promise<boolean>;
  abstract hostForSession(input: { sessionToken: string }): Promise<HostId | undefined>;
  abstract desiredState(input: DesiredStateInput): Promise<HostDesiredState>;
  abstract observeReport(input: { reported: HostReportedState }): Promise<boolean>;
  abstract lastObservation(): Promise<HostObservation | undefined>;
}

export class AgentRepository extends Repository implements AgentRepositoryContract {
  readonly #sessions = new AgentSessions();
  readonly #secretsKey: TenantSecretsKey;

  constructor({ sql, secretsKey }: { sql: TypedSQL<Queries>; secretsKey: TenantSecretsKey }) {
    super(sql);
    this.#secretsKey = secretsKey;
  }

  async registerHost({ originId }: { originId: string }): Promise<HostId | undefined> {
    const existing = await this.hostForIdentity({ identity: originId });
    if (existing !== undefined) {
      return this.activeHost({ hostId: existing });
    }
    const [registered] = await this.sql.RegisterHost`
      INSERT INTO nibrun.hosts (origin_id) VALUES (${originId})
      ON CONFLICT (origin_id) DO UPDATE SET origin_id = EXCLUDED.origin_id
      WHERE nibrun.hosts.retired_at IS NULL
      RETURNING id
    `;
    return registered?.id;
  }

  async hostForIdentity({ identity }: { identity: string }): Promise<HostId | undefined> {
    // Existing agents persist the returned id and present it instead of their original identity.
    const [host] = await this.sql.SelectHostForIdentity`
      SELECT id FROM nibrun.hosts
      WHERE id::text = lower(${identity}) OR origin_id = ${identity}
      ORDER BY (id::text = lower(${identity})) DESC
      LIMIT 1
    `;
    return host?.id;
  }

  async saveSession({
    sessionToken,
    hostId,
    expiresAt,
  }: {
    sessionToken: SecretString;
    hostId: HostId;
    expiresAt: Date;
  }): Promise<boolean> {
    if ((await this.activeHost({ hostId })) === undefined) {
      return false;
    }
    this.#sessions.open({ sessionToken, hostId, expiresAt });
    return true;
  }

  async hostForSession({ sessionToken }: { sessionToken: string }): Promise<HostId | undefined> {
    const hostId = this.#sessions.hostFor({ sessionToken, now: new Date() });
    if (hostId === undefined) {
      return undefined;
    }
    const active = await this.activeHost({ hostId });
    if (active === undefined) {
      this.#sessions.close({ sessionToken });
    }
    return active;
  }

  async observeReport({ reported }: { reported: HostReportedState }): Promise<boolean> {
    const [host] = await this.sql.ObserveHostReport`
      UPDATE nibrun.hosts
      SET reported_state = ${reported.state}, last_seen_at = now()
      WHERE id = ${reported.hostId} AND retired_at IS NULL
      RETURNING id
    `;
    if (host === undefined) {
      return false;
    }
    return true;
  }

  async lastObservation(): Promise<HostObservation | undefined> {
    const [host] = await this.sql.SelectLastHostObservation`
      /* @notNull last_seen_at */
      SELECT id, reported_state, last_seen_at FROM nibrun.hosts
      WHERE retired_at IS NULL AND last_seen_at IS NOT NULL
      ORDER BY last_seen_at DESC, id DESC
      LIMIT 1
    `;
    return host === undefined
      ? undefined
      : {
          hostId: host.id,
          reportedAt: Value.Parse(TimestampSchema, host.last_seen_at.toISOString()),
          state: host.reported_state,
        };
  }

  private async activeHost({ hostId }: { hostId: HostId }): Promise<HostId | undefined> {
    const [host] = await this.sql.SelectActiveSessionHost`
      SELECT id FROM nibrun.hosts WHERE id = ${hostId} AND retired_at IS NULL
    `;
    return host?.id;
  }

  desiredState(input: DesiredStateInput): Promise<HostDesiredState> {
    // A handoff must not split one desired document across two host assignments.
    return this.sql.begin('ISOLATION LEVEL REPEATABLE READ, READ ONLY', (sql) =>
      this.selectDesiredState({ sql, ...input }),
    );
  }

  private async selectDesiredState({
    sql,
    hostId,
    retainedDeploymentsPerApp,
    includeActivationGroups,
  }: DesiredStateInput & { sql: TypedTransactionSQL<Queries> }): Promise<HostDesiredState> {
    // An artifact still awaiting its upload cannot be deployed or exported — the deployment
    // that would name it is refused — so what reaches a host here always has its bytes.
    //
    // Together rather than one after another: none of them reads what another returns, and this
    // runs on every poll of every host.
    const [
      retainedArtifacts,
      deployments,
      activationRows,
      volumes,
      hostnameRows,
      environmentRows,
      exports,
      exportEnvironmentRows,
    ] = await Promise.all([
      sql.SelectRetainedDeploymentArtifacts`
          /* @notNull digest */
          SELECT DISTINCT ar.digest
          FROM nibrun.app_hosts h
          JOIN LATERAL (
            SELECT d.artifact_id FROM nibrun.deployments d
            WHERE d.app_id = h.app_id
            ORDER BY d.id DESC
            LIMIT ${retainedDeploymentsPerApp}
          ) d ON true
          JOIN nibrun.artifacts ar ON ar.id = d.artifact_id
          WHERE h.host_id = ${hostId} AND ar.digest IS NOT NULL
          ORDER BY ar.digest
        `,
      sql.SelectDesiredDeployments`
          /* @notNull digest */
          SELECT id, app_id, state,
                 digest, size_bytes, object_key, original_file_name, oci_image_repository, oci_image_program, oci_image_working_directory,
                 http_port, has_extra_public_port, args, vcpu_count, memory_mib,
                 health_check_path, health_check_interval_ms, health_check_timeout_ms,
                 health_check_grace_period_ms, health_check_healthy_threshold,
                 health_check_unhealthy_threshold,
                 restart_max_restarts, restart_initial_backoff_ms, restart_max_backoff_ms,
                 restart_backoff_factor, restart_reset_after_ms, config_id,
                 activation, idle_timeout_ms, deployment_state,
                 access_kind, access_header, access_format, access_issuer, access_audiences,
                 access_jwks_url
          FROM nibrun.desired_deployments
          WHERE id IN (SELECT deployment_id FROM nibrun.app_hosts WHERE host_id = ${hostId})
          ORDER BY app_id, id
        `,
      includeActivationGroups
        ? sql.SelectDesiredActivationGroups`
          SELECT a.id AS app_id, p.id AS group_id,
                 s.plan_id, s.status, s.current_period_end, s.ends_at, s.cancel_at_period_end,
                 s.purchased_always_on, s.purchased_memory_mib,
                 b.extra_apps, b.extra_always_on, b.extra_memory_mib, b.extra_custom_domains
          FROM nibrun.app_hosts h
          JOIN nibrun.apps a ON a.id = h.app_id
          JOIN nibrun.profiles p ON p.owner_id = a.owner_id
          LEFT JOIN nibrun.subscriptions s ON s.owner_id = p.owner_id
          LEFT JOIN nibrun.polar_benefits b ON b.owner_id = p.owner_id
          WHERE h.host_id = ${hostId}
        `
        : undefined,
      sql.SelectDesiredVolumes`
          SELECT v.app_id, v.state,
                 v.seed_digest, v.seed_size_bytes, v.seed_object_key, v.seed_original_file_name,
                 s.volume_storage_endpoint, s.volume_storage_bucket, s.volume_storage_prefix,
                 s.volume_storage_region, s.volume_storage_auth_kind, s.volume_storage_access_key_id,
                 s.volume_storage_secret_access_key, s.volume_storage_session_token,
                 s.volume_storage_encryption_password
          FROM nibrun.desired_volumes v
          LEFT JOIN LATERAL (
            SELECT c.volume_storage_endpoint, c.volume_storage_bucket, c.volume_storage_prefix,
                   c.volume_storage_region, c.volume_storage_auth_kind, c.volume_storage_access_key_id,
                   c.volume_storage_secret_access_key, c.volume_storage_session_token,
                   c.volume_storage_encryption_password
            FROM nibrun.deployments d
            JOIN nibrun.app_configs c ON c.id = d.config_id
            WHERE d.app_id = v.app_id
            ORDER BY d.id DESC
            LIMIT 1
          ) s ON true
          WHERE v.app_id IN (SELECT app_id FROM nibrun.app_hosts WHERE host_id = ${hostId})
          ORDER BY v.app_id
        `,
      sql.SelectDesiredHostnames`
          SELECT app_id, hostname, kind FROM nibrun.desired_hostnames
          WHERE app_id IN (SELECT app_id FROM nibrun.app_hosts WHERE host_id = ${hostId})
          ORDER BY app_id, hostname
        `,
      sql.SelectDesiredEnvironment`
          SELECT deployment_id, name, value FROM nibrun.desired_environment
          WHERE deployment_id IN (SELECT deployment_id FROM nibrun.app_hosts WHERE host_id = ${hostId})
          ORDER BY deployment_id, name
        `,
      sql.SelectDesiredExports`
          /* @notNull digest */
          SELECT e.id, e.app_id, e.object_key, e.state,
                 e.digest, e.size_bytes, e.artifact_object_key, e.original_file_name, e.config_id,
                 e.oci_image_repository, e.oci_image_program, e.oci_image_working_directory, c.http_port, c.args
          FROM nibrun.desired_exports e
          LEFT JOIN nibrun.app_configs c ON c.id = e.config_id
          WHERE e.app_id IN (SELECT app_id FROM nibrun.app_hosts WHERE host_id = ${hostId})
          ORDER BY e.id
        `,
      sql.SelectDesiredExportEnvironment`
          SELECT export_id, name, value FROM nibrun.desired_export_environment
          WHERE export_id IN (
            SELECT e.id FROM nibrun.exports e
            JOIN nibrun.app_hosts h ON h.app_id = e.app_id
            WHERE h.host_id = ${hostId}
          )
          ORDER BY export_id, name
        `,
    ]);

    const hostnames = hostnamesByApp(hostnameRows);
    const environments = environmentByDeployment(environmentRows);
    const exportEnvironments = environmentByExport(exportEnvironmentRows);
    const instances = deployments.map((row) =>
      toDesiredInstance({ row, hostnames, environments, secretsKey: this.#secretsKey }),
    );

    return {
      hostId,
      retainedArtifactDigests: retainedArtifacts.map((row) => row.digest),
      volumes: volumes.map((row) => toDesiredVolume({ row, secretsKey: this.#secretsKey })),
      ...(activationRows
        ? groupDesiredInstances({ instances, rows: activationRows })
        : { instances }),
      checkpoints: [],
      exports: exports.map((row) =>
        toDesiredExport({ row, environments: exportEnvironments, secretsKey: this.#secretsKey }),
      ),
    };
  }
}
