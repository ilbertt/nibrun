import { isCloudflareAccessHeader } from '@repo/api-constants';
import { CLOUDFLARE_ACCESS_REMOVAL_HINT } from '@repo/app-ui';
import type { AppId, Hostname } from '@repo/protocol';
import type { Queries } from '#db/queries.gen.ts';
import type { AppHostnameState } from '#lib/api/app.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { CUSTOM_KIND } from '#lib/app-hostname.ts';
import { ConflictError } from '#lib/errors.ts';
import { lockApp } from '#repositories/apps.repository.ts';
import type { EdgeReport } from '#repositories/custom-hostnames.repository.ts';
import { lockExistingProfile } from '#repositories/plan-limits.ts';
import { Repository, TEXT_ARRAY } from '#repositories/repository.ts';
import { SubscriptionsRepository } from '#repositories/subscriptions.repository.ts';

export type AppHostnameRow = Queries['SelectAppHostnamesByApp'];
export type OwnedAppHostnameRow = Queries['SelectAppHostnamesByOwner'];
type ClaimRow = Queries['ClaimCustomAppHostname'];
/** A custom hostname with the one column its owner is never shown: where it lives at the edge. */
export type CustomHostnameRow = AppHostnameRow &
  Pick<Queries['DeleteCustomAppHostname'], 'cloudflare_id'>;

/**
 * What claiming a hostname for an app came to. `taken` is a name another app holds — nothing of
 * that app's is carried here, only that the name is not this one's to have.
 */
export type CustomHostnameClaim =
  | { outcome: 'created'; row: CustomHostnameRow }
  | { outcome: 'held'; row: CustomHostnameRow }
  | { outcome: 'quota-reached' }
  | { outcome: 'taken' };
export type PendingHostnameRow = Queries['SelectPendingCustomHostnames'];
export type DisposableAppHostnameRow = Queries['SelectDisposableAppHostnames'];

type OwnedApp = { appId: AppId; ownerId: OwnerId };

type RemovedHostname = Queries['DeleteCustomAppHostname'];

/**
 * The names an app answers on.
 *
 * Its own concern rather than part of the app: an app is created once and read back, while a
 * brought domain has a life of its own — claimed, proved at the edge, and given up — against a
 * table nothing else writes. Minting the one nibrun issues stays with creating the app, because
 * that happens in the same transaction and an app without a hostname is not an app.
 */
export abstract class AppHostnamesRepositoryContract {
  abstract listByOwner(input: { ownerId: OwnerId }): Promise<OwnedAppHostnameRow[]>;
  abstract listByApp(input: OwnedApp): Promise<AppHostnameRow[]>;
  abstract addCustom(input: OwnedApp & { hostname: Hostname }): Promise<CustomHostnameClaim | null>;
  abstract attachCustom(input: {
    hostname: Hostname;
    cloudflareId: string;
    dcvTarget: string | null;
  }): Promise<AppHostnameRow | null>;
  abstract setCustomState(input: { hostname: Hostname; state: AppHostnameState }): Promise<boolean>;
  abstract recordEdgeReport(input: { hostname: Hostname; report: EdgeReport }): Promise<boolean>;
  abstract removeCustom(input: OwnedApp & { hostname: Hostname }): Promise<RemovedHostname | null>;
  abstract listPendingCustom(input: {
    after: string | null;
    limit: number;
  }): Promise<PendingHostnameRow[]>;
  abstract listDisposable(input: { appId: AppId }): Promise<DisposableAppHostnameRow[]>;
  abstract removeDisposable(input: { appId: AppId; hostname: Hostname }): Promise<boolean>;
}

/**
 * The outer join leaves every column of a claim nullable together, and they are read back
 * together: a claim is whole or it is the one row that says the name was somebody else's.
 */
function toClaim(row: ClaimRow): CustomHostnameClaim {
  if (
    row.created === null ||
    row.hostname === null ||
    row.kind === null ||
    row.state === null ||
    row.edge_errors === null ||
    row.created_at === null
  ) {
    return { outcome: row.has_capacity ? 'taken' : 'quota-reached' };
  }
  return {
    outcome: row.created ? 'created' : 'held',
    row: {
      hostname: row.hostname,
      kind: row.kind,
      state: row.state,
      dcv_target: row.dcv_target,
      edge_errors: row.edge_errors,
      cloudflare_id: row.cloudflare_id,
      created_at: row.created_at,
    },
  };
}

export class AppHostnamesRepository extends Repository implements AppHostnamesRepositoryContract {
  listByOwner({ ownerId }: { ownerId: OwnerId }): Promise<OwnedAppHostnameRow[]> {
    return this.sql.SelectAppHostnamesByOwner`
      SELECT h.app_id, h.hostname, h.kind, h.state, h.dcv_target, h.edge_errors, h.created_at
      FROM nibrun.app_hostnames h
      JOIN nibrun.live_apps a ON a.id = h.app_id
      WHERE a.owner_id = ${ownerId}
      ORDER BY h.app_id, h.hostname
    `;
  }

  listByApp({ appId, ownerId }: OwnedApp): Promise<AppHostnameRow[]> {
    return this.sql.SelectAppHostnamesByApp`
      SELECT h.hostname, h.kind, h.state, h.dcv_target, h.edge_errors, h.created_at
      FROM nibrun.app_hostnames h
      JOIN nibrun.live_apps a ON a.id = h.app_id
      WHERE h.app_id = ${appId} AND a.owner_id = ${ownerId}
      ORDER BY h.hostname
    `;
  }

  /**
   * Written before the edge is asked for anything, so a row exists to find the custom hostname by
   * if this process dies before the edge answers. The reverse order would leave a hostname at the
   * edge that nothing here names, and nothing to notice it.
   *
   * One statement for every way it can go, so the name is claimed or read as it stood at the same
   * instant. The unique index is what refuses a taken name; `DO NOTHING` rather than a no-op
   * update on the app's own row, because any update moves `updated_at`, which says when the edge
   * last reported something new. Which of the two the conflict was is read back in the same
   * statement, scoped to this app — another app's row is never selected, only found missing.
   *
   * Null when the app is not the caller's, which is the one case that yields no row at all.
   */
  addCustom({
    appId,
    ownerId,
    hostname,
  }: OwnedApp & { hostname: Hostname }): Promise<CustomHostnameClaim | null> {
    return this.sql.begin(async (tx) => {
      // Take the lock in a separate statement: a waiter must count claims in a fresh snapshot.
      if (
        !(await lockExistingProfile({ tx, ownerId })) ||
        !(await lockApp({ tx, appId, ownerId }))
      ) {
        return null;
      }
      const plan = await new SubscriptionsRepository(tx).plan(ownerId);
      const [row] = await tx.ClaimCustomAppHostname`
      /* @type state import('#lib/api/app.ts').AppHostnameState | null */
      WITH app AS (
        SELECT a.id, (
          SELECT count(*) FROM nibrun.app_hostnames h
          WHERE h.app_id = a.id AND h.kind = ${CUSTOM_KIND}
        ) < ${plan.customDomains}::integer AS has_capacity
        FROM nibrun.live_apps a
        WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
      ), created AS (
        INSERT INTO nibrun.app_hostnames (app_id, hostname, kind)
        SELECT app.id, ${hostname}, ${CUSTOM_KIND} FROM app
        WHERE app.has_capacity
        ON CONFLICT (hostname) DO NOTHING
        RETURNING hostname, kind, state, dcv_target, edge_errors, cloudflare_id, created_at
      ), held AS (
        SELECT h.hostname, h.kind, h.state, h.dcv_target, h.edge_errors, h.cloudflare_id,
               h.created_at
        FROM nibrun.app_hostnames h
        JOIN app ON app.id = h.app_id
        WHERE h.hostname = ${hostname} AND h.kind = ${CUSTOM_KIND}
      )
      SELECT app.has_capacity, own.created, own.hostname, own.kind, own.state, own.dcv_target, own.edge_errors,
             own.cloudflare_id, own.created_at
      FROM app
      LEFT JOIN (
        SELECT true AS created, * FROM created
        UNION ALL
        SELECT false AS created, * FROM held
      ) own ON true
    `;
      return row === undefined ? null : toClaim(row);
    });
  }

  async attachCustom({
    hostname,
    cloudflareId,
    dcvTarget,
  }: {
    hostname: Hostname;
    cloudflareId: string;
    dcvTarget: string | null;
  }): Promise<AppHostnameRow | null> {
    const [row] = await this.sql.UpdateCustomAppHostnameEdge`
      UPDATE nibrun.app_hostnames
      SET cloudflare_id = ${cloudflareId}, dcv_target = ${dcvTarget}
      WHERE hostname = ${hostname} AND kind = ${CUSTOM_KIND}
      RETURNING hostname, kind, state, dcv_target, edge_errors, created_at
    `;
    return row ?? null;
  }

  async setCustomState({
    hostname,
    state,
  }: {
    hostname: Hostname;
    state: AppHostnameState;
  }): Promise<boolean> {
    const [row] = await this.sql.UpdateCustomAppHostnameState`
      UPDATE nibrun.app_hostnames
      SET state = ${state}
      WHERE hostname = ${hostname} AND kind = ${CUSTOM_KIND} AND state <> ${state}
      RETURNING hostname
    `;
    return row !== undefined;
  }

  /**
   * Whether anything the edge said is new. Guarded on every column rather than written through,
   * so the row's `updated_at` marks the last time the edge said something different — the pass
   * asking is on every host report, and a row rewritten on each would date nothing.
   *
   * Untagged for the reason `insertEnvironment` is: `sql.array` is a clause the generator blanks
   * out before it parses the statement, and `SET edge_errors =` is not a statement. The one
   * column read back is hand-typed instead.
   */
  async recordEdgeReport({
    hostname,
    report,
  }: {
    hostname: Hostname;
    report: EdgeReport;
  }): Promise<boolean> {
    const errors = this.sql.array(report.errors, TEXT_ARRAY);
    const [row] = await this.sql<Array<{ hostname: Hostname }>>`
      UPDATE nibrun.app_hostnames
      SET state = ${report.state},
          edge_status = ${report.status},
          edge_ssl_status = ${report.sslStatus},
          edge_errors = ${errors}
      WHERE hostname = ${hostname} AND kind = ${CUSTOM_KIND}
        AND (state, edge_status, edge_ssl_status, edge_errors) IS DISTINCT FROM
            (${report.state}::text, ${report.status}::text, ${report.sslStatus}::text, ${errors})
      RETURNING hostname
    `;
    return row !== undefined;
  }

  /**
   * By hostname rather than by id: the caller has the name the owner typed, and the name is
   * unique across every app. Guarded on ownership and on kind, so neither another owner's domain
   * nor an app's own platform hostname can be removed through this.
   */
  removeCustom({
    appId,
    ownerId,
    hostname,
  }: OwnedApp & { hostname: Hostname }): Promise<RemovedHostname | null> {
    return this.sql.begin(async (tx) => {
      if (!(await lockApp({ tx, appId, ownerId }))) {
        return null;
      }
      const [removed] = await tx.DeleteCustomAppHostname`
        DELETE FROM nibrun.app_hostnames h
        USING nibrun.live_apps a
        WHERE h.app_id = a.id
          AND h.app_id = ${appId} AND a.owner_id = ${ownerId}
          AND h.hostname = ${hostname} AND h.kind = ${CUSTOM_KIND}
        RETURNING h.cloudflare_id
      `;
      if (!removed) {
        return null;
      }
      const [last] = await tx.SelectAccessAfterLastDomainRemoval`
        SELECT saved.access_header AS saved_header, deployed.access_header AS deployed_header
        FROM nibrun.live_apps a
        JOIN LATERAL (
          SELECT c.access_header FROM nibrun.app_configs c
          WHERE c.app_id = a.id ORDER BY c.id DESC LIMIT 1
        ) saved ON true
        LEFT JOIN nibrun.latest_app_deployments latest ON latest.app_id = a.id
        LEFT JOIN nibrun.deployments d ON d.id = latest.deployment_id
        LEFT JOIN nibrun.app_configs deployed ON deployed.id = d.config_id
        WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
          AND NOT EXISTS (
            SELECT 1 FROM nibrun.app_hostnames h WHERE h.app_id = a.id AND h.kind = ${CUSTOM_KIND}
          )
      `;
      if (
        isCloudflareAccessHeader(last?.saved_header) ||
        isCloudflareAccessHeader(last?.deployed_header)
      ) {
        throw new ConflictError(CLOUDFLARE_ACCESS_REMOVAL_HINT);
      }
      return removed;
    });
  }

  /**
   * The next batch of custom hostnames still waiting, whatever app they belong to and whoever
   * owns them: this feeds the pass that asks the edge what became of them, which answers to
   * nobody's request.
   *
   * Taken up from `after` rather than from the top, and round to the top once past the end, so
   * a batch's worth of older rows cannot hold the ones behind them out of every pass until they
   * settle. A boolean sorts false before true, which is what puts the rows not yet reached this
   * lap ahead of the ones already asked about; with no cursor every row compares unknown and
   * the order is the plain one.
   */
  listPendingCustom({
    after,
    limit,
  }: {
    after: string | null;
    limit: number;
  }): Promise<PendingHostnameRow[]> {
    return this.sql.SelectPendingCustomHostnames`
      SELECT h.id, h.hostname, h.cloudflare_id, h.created_at
      FROM nibrun.app_hostnames h
      WHERE h.state = 'pending' AND h.kind = ${CUSTOM_KIND}
      ORDER BY h.id <= ${after}::uuid, h.id
      LIMIT ${limit}
    `;
  }

  listDisposable({ appId }: { appId: AppId }): Promise<DisposableAppHostnameRow[]> {
    return this.sql.SelectDisposableAppHostnames`
      SELECT h.hostname, h.kind, h.cloudflare_id
      FROM nibrun.app_hostnames h
      JOIN nibrun.apps a ON a.id = h.app_id
      WHERE h.app_id = ${appId} AND a.state IN ('deleting', 'deleted')
      ORDER BY h.id
    `;
  }

  async removeDisposable({
    appId,
    hostname,
  }: {
    appId: AppId;
    hostname: Hostname;
  }): Promise<boolean> {
    const [removed] = await this.sql.DeleteDisposableAppHostname`
      DELETE FROM nibrun.app_hostnames h
      USING nibrun.apps a
      WHERE h.app_id = a.id
        AND h.app_id = ${appId} AND h.hostname = ${hostname}
        AND a.state IN ('deleting', 'deleted')
      RETURNING h.hostname
    `;
    return removed !== undefined;
  }
}
