import type { TypedSQL } from '@ilbertt/bun-sqlgen';
import type { AppId, Filename, ObjectKey, Sha256Digest } from '@repo/protocol';
import type { Queries } from '#db/queries.gen.ts';
import type { ArtifactId, OwnerId } from '#lib/api/identifiers.ts';
import { Repository } from '#repositories/repository.ts';

export type ArtifactRow = Queries['SelectArtifactById'];
export type PendingArtifactRow = Queries['SelectPendingArtifact'];
export type AbandonedArtifactRow = Queries['SelectAbandonedArtifacts'];

export type InsertPendingArtifactInput = {
  appId: AppId;
  ownerId: OwnerId;
  originalFileName: Filename;
  // Only an artifact the api fetched has one, so the column it lands in is nullable and this is
  // how a caller says the bytes were sent instead.
  originalFileUrl: string | null;
  // What the download was held to, where anybody said. Null is every upload, every url nobody
  // vouched for, and every url whose bytes are not this api's to hand on.
  sourceDigest: Sha256Digest | null;
  // Whether the app takes this one artifact and no other, pending or not.
  onlyOne: boolean;
};

type ArtifactInsertRefusal = { outcome: 'no-app' } | { outcome: 'held' };

export type ArtifactInsert<Row> = { outcome: 'created'; row: Row } | ArtifactInsertRefusal;
export type PendingArtifactInsert = ArtifactInsert<PendingArtifactRow>;

export type CompleteArtifactInput = {
  appId: AppId;
  artifactId: ArtifactId;
  ownerId: OwnerId;
  digest: Sha256Digest;
  sizeBytes: number;
  objectKey: ObjectKey;
};

export abstract class ArtifactsRepositoryContract {
  abstract insertPending(input: InsertPendingArtifactInput): Promise<PendingArtifactInsert>;
  abstract complete(input: CompleteArtifactInput): Promise<ArtifactRow | null>;
  abstract remove(input: { appId: AppId; artifactId: ArtifactId; ownerId: OwnerId }): Promise<void>;
  abstract findPending(input: {
    appId: AppId;
    artifactId: ArtifactId;
    ownerId: OwnerId;
  }): Promise<PendingArtifactRow | null>;
  abstract listAbandoned(input: { olderThanSeconds: number }): Promise<AbandonedArtifactRow[]>;
  abstract removeAbandoned(input: { artifactId: ArtifactId }): Promise<void>;
  abstract listByApp(input: { appId: AppId; ownerId: OwnerId }): Promise<ArtifactRow[]>;
  abstract findById(input: {
    appId: AppId;
    artifactId: ArtifactId;
    ownerId: OwnerId;
  }): Promise<ArtifactRow | null>;
}

/**
 * Check after acquiring the app lock so competing binary and image registrations see each
 * other's commits. Pending binary uploads occupy the same slot as completed artifacts.
 */
export async function artifactLimitRefusal({
  tx,
  appId,
  ownerId,
}: {
  tx: TypedSQL<Queries>;
  appId: AppId;
  ownerId: OwnerId;
}): Promise<ArtifactInsertRefusal | undefined> {
  const [locked] = await tx.SelectAppForOnlyArtifact`
    SELECT a.id FROM nibrun.live_apps a
    WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
    FOR UPDATE
  `;
  if (!locked) {
    return { outcome: 'no-app' };
  }
  const [held] = await tx.SelectArtifactHeldByApp`
    SELECT ar.id FROM nibrun.artifacts ar WHERE ar.app_id = ${appId} LIMIT 1
  `;
  return held ? { outcome: 'held' } : undefined;
}

/**
 * `digest IS NOT NULL` is what separates an artifact from an upload still in flight, so every
 * read that returns one carries it. A row without it names bytes that may never arrive.
 */
export class ArtifactsRepository extends Repository implements ArtifactsRepositoryContract {
  insertPending({
    appId,
    ownerId,
    originalFileName,
    originalFileUrl,
    sourceDigest,
    onlyOne,
  }: InsertPendingArtifactInput): Promise<PendingArtifactInsert> {
    return this.sql.begin(async (tx): Promise<PendingArtifactInsert> => {
      if (onlyOne) {
        const refusal = await artifactLimitRefusal({ tx, appId, ownerId });
        if (refusal) {
          return refusal;
        }
      }
      const [row] = await tx.InsertPendingArtifact`
        INSERT INTO nibrun.artifacts (app_id, original_file_name, original_file_url, source_digest)
        SELECT a.id, ${originalFileName}, ${originalFileUrl}, ${sourceDigest}
        FROM nibrun.live_apps a
        WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
        /* @notNull original_file_name */
        RETURNING id, app_id, original_file_name, original_file_url, created_at
      `;
      return row ? { outcome: 'created', row } : { outcome: 'no-app' };
    });
  }

  /**
   * Only ever the first time: the guard is what stops a second report of the same upload from
   * rewriting an artifact a deployment already points at.
   */
  async complete({
    appId,
    artifactId,
    ownerId,
    digest,
    sizeBytes,
    objectKey,
  }: CompleteArtifactInput): Promise<ArtifactRow | null> {
    const [row] = await this.sql.CompleteArtifact`
      /* @notNull original_file_name */
      /* @notNull digest */
      /* @notNull size_bytes */
      /* @notNull object_key */
      UPDATE nibrun.artifacts ar
      SET digest = ${digest}, size_bytes = ${sizeBytes}, object_key = ${objectKey}
      FROM nibrun.live_apps a
      WHERE ar.id = ${artifactId} AND ar.app_id = ${appId} AND a.id = ar.app_id
        AND a.owner_id = ${ownerId} AND ar.digest IS NULL AND ar.oci_image_repository IS NULL
      RETURNING ar.id, ar.app_id, ar.digest, ar.size_bytes, ar.object_key, ar.original_file_name,
                ar.original_file_url, ar.created_at
    `;
    return row ?? null;
  }

  async remove({
    appId,
    artifactId,
    ownerId,
  }: {
    appId: AppId;
    artifactId: ArtifactId;
    ownerId: OwnerId;
  }): Promise<void> {
    await this.sql.DeleteArtifact`
      DELETE FROM nibrun.artifacts ar
      USING nibrun.live_apps a
      WHERE ar.id = ${artifactId} AND ar.app_id = ${appId} AND a.id = ar.app_id
        AND a.owner_id = ${ownerId} AND ar.digest IS NULL AND ar.oci_image_repository IS NULL
    `;
  }

  async findPending({
    appId,
    artifactId,
    ownerId,
  }: {
    appId: AppId;
    artifactId: ArtifactId;
    ownerId: OwnerId;
  }): Promise<PendingArtifactRow | null> {
    const [row] = await this.sql.SelectPendingArtifact`
      /* @notNull original_file_name */
      SELECT ar.id, ar.app_id, ar.original_file_name, ar.original_file_url, ar.created_at
      FROM nibrun.artifacts ar
      JOIN nibrun.live_apps a ON a.id = ar.app_id
      WHERE ar.id = ${artifactId} AND ar.app_id = ${appId} AND a.owner_id = ${ownerId}
        AND ar.digest IS NULL AND ar.oci_image_repository IS NULL
    `;
    return row ?? null;
  }

  /**
   * An upload nobody ever reported on. Old enough that the signed URL it was handed has long
   * expired, so nothing is still on its way to the key this row is addressed by.
   */
  listAbandoned({
    olderThanSeconds,
  }: {
    olderThanSeconds: number;
  }): Promise<AbandonedArtifactRow[]> {
    return this.sql.SelectAbandonedArtifacts`
      SELECT ar.id, ar.app_id
      FROM nibrun.artifacts ar
      WHERE ar.digest IS NULL
        AND ar.created_at < now() - make_interval(secs => ${olderThanSeconds})
    `;
  }

  /**
   * No owner, because no owner asked: this is the sweep, and the row it names came from a listing
   * of what is still pending rather than from anybody's request. `digest IS NULL` is carried
   * anyway, so a row completed since that listing is left alone.
   */
  async removeAbandoned({ artifactId }: { artifactId: ArtifactId }): Promise<void> {
    await this.sql.DeleteAbandonedArtifact`
      DELETE FROM nibrun.artifacts ar
      WHERE ar.id = ${artifactId} AND ar.digest IS NULL AND ar.oci_image_repository IS NULL
    `;
  }

  listByApp({ appId, ownerId }: { appId: AppId; ownerId: OwnerId }): Promise<ArtifactRow[]> {
    return this.sql.SelectArtifactsByApp`
      /* @notNull original_file_name */
      /* @notNull digest */
      /* @notNull size_bytes */
      /* @notNull object_key */
      SELECT ar.id, ar.app_id, ar.digest, ar.size_bytes, ar.object_key, ar.original_file_name,
             ar.original_file_url, ar.created_at
      FROM nibrun.artifacts ar
      JOIN nibrun.live_apps a ON a.id = ar.app_id
      WHERE ar.app_id = ${appId} AND a.owner_id = ${ownerId} AND ar.digest IS NOT NULL AND ar.oci_image_repository IS NULL
      ORDER BY ar.id DESC
    `;
  }

  async findById({
    appId,
    artifactId,
    ownerId,
  }: {
    appId: AppId;
    artifactId: ArtifactId;
    ownerId: OwnerId;
  }): Promise<ArtifactRow | null> {
    const [row] = await this.sql.SelectArtifactById`
      /* @notNull original_file_name */
      /* @notNull digest */
      /* @notNull size_bytes */
      /* @notNull object_key */
      SELECT ar.id, ar.app_id, ar.digest, ar.size_bytes, ar.object_key, ar.original_file_name,
             ar.original_file_url, ar.created_at
      FROM nibrun.artifacts ar
      JOIN nibrun.live_apps a ON a.id = ar.app_id
      WHERE ar.id = ${artifactId} AND ar.app_id = ${appId} AND a.owner_id = ${ownerId}
        AND ar.digest IS NOT NULL AND ar.oci_image_repository IS NULL
    `;
    return row ?? null;
  }
}
