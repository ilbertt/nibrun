import type { AppId, OciImage } from '@repo/protocol';
import type { Queries } from '#db/queries.gen.ts';
import type { ArtifactId, OwnerId } from '#lib/api/identifiers.ts';
import { type ArtifactInsert, artifactLimitRefusal } from '#repositories/artifacts.repository.ts';
import { Repository } from '#repositories/repository.ts';

export type ImageArtifactRow = Queries['SelectImageArtifact'];
type OwnedApp = { appId: AppId; ownerId: OwnerId };
type InsertImageInput = OwnedApp & { image: OciImage; onlyOne: boolean };

export abstract class ImageArtifactsRepositoryContract {
  abstract insert(input: InsertImageInput): Promise<ArtifactInsert<ImageArtifactRow>>;
  abstract findById(input: OwnedApp & { artifactId: ArtifactId }): Promise<ImageArtifactRow | null>;
  abstract listByApp(input: OwnedApp): Promise<ImageArtifactRow[]>;
}

export class ImageArtifactsRepository
  extends Repository
  implements ImageArtifactsRepositoryContract
{
  insert({
    appId,
    ownerId,
    image,
    onlyOne,
  }: InsertImageInput): Promise<ArtifactInsert<ImageArtifactRow>> {
    return this.sql.begin(async (tx) => {
      if (onlyOne) {
        const refusal = await artifactLimitRefusal({ tx, appId, ownerId });
        if (refusal) {
          return refusal;
        }
      }
      const [row] = await tx.InsertImageArtifact`
        /* @notNull digest */
        /* @notNull oci_image_repository */
        /* @notNull oci_image_program */
        /* @notNull oci_image_working_directory */
        INSERT INTO nibrun.artifacts (app_id, digest, oci_image_repository, oci_image_program, oci_image_working_directory)
        SELECT a.id, ${image.digest}, ${image.repository}, ${image.program}, ${image.workingDirectory}
        FROM nibrun.live_apps a
        WHERE a.id = ${appId} AND a.owner_id = ${ownerId}
        RETURNING id, app_id, digest, oci_image_repository, oci_image_program, oci_image_working_directory, created_at
      `;
      return row ? { outcome: 'created', row } : { outcome: 'no-app' };
    });
  }

  async findById({
    appId,
    ownerId,
    artifactId,
  }: OwnedApp & { artifactId: ArtifactId }): Promise<ImageArtifactRow | null> {
    const [row] = await this.sql.SelectImageArtifact`
      /* @notNull digest */
      /* @notNull oci_image_repository */
      /* @notNull oci_image_program */
      /* @notNull oci_image_working_directory */
      SELECT ar.id, ar.app_id, ar.digest, ar.oci_image_repository, ar.oci_image_program, ar.oci_image_working_directory, ar.created_at
      FROM nibrun.artifacts ar
      JOIN nibrun.live_apps a ON a.id = ar.app_id
      WHERE ar.id = ${artifactId} AND ar.app_id = ${appId} AND a.owner_id = ${ownerId}
        AND ar.oci_image_repository IS NOT NULL
    `;
    return row ?? null;
  }

  listByApp({ appId, ownerId }: OwnedApp): Promise<ImageArtifactRow[]> {
    return this.sql.SelectImageArtifactsByApp`
      /* @notNull digest */
      /* @notNull oci_image_repository */
      /* @notNull oci_image_program */
      /* @notNull oci_image_working_directory */
      SELECT ar.id, ar.app_id, ar.digest, ar.oci_image_repository, ar.oci_image_program, ar.oci_image_working_directory, ar.created_at
      FROM nibrun.artifacts ar
      JOIN nibrun.live_apps a ON a.id = ar.app_id
      WHERE ar.app_id = ${appId} AND a.owner_id = ${ownerId} AND ar.oci_image_repository IS NOT NULL
      ORDER BY ar.id DESC
    `;
  }
}
