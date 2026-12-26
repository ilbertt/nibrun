import type { AppId, OciImage } from '@repo/protocol';
import type { ImageArtifact } from '#lib/api/artifact.ts';
import type { ArtifactId, OwnerId } from '#lib/api/identifiers.ts';
import { BadRequestError } from '#lib/errors.ts';
import {
  publicImageRegistry,
  supportedPublicImageRegistries,
} from '#lib/public-image-registries.ts';
import { toTimestamp } from '#lib/timestamp.ts';
import type {
  ImageArtifactRow,
  ImageArtifactsRepositoryContract,
} from '#repositories/image-artifacts.repository.ts';
import { type ArtifactUploadGrant, takenPlace } from '#services/artifacts.service.ts';
import { Service } from '#services/service.ts';

type OwnedApp = { appId: AppId; ownerId: OwnerId };

function toImageArtifact(row: ImageArtifactRow): ImageArtifact {
  return {
    id: row.id,
    appId: row.app_id,
    createdAt: toTimestamp(row.created_at),
    kind: 'oci',
    digest: row.digest,
    repository: row.oci_image_repository,
    program: row.oci_image_program,
    workingDirectory: row.oci_image_working_directory,
  };
}

export class ImageArtifactsService extends Service {
  private readonly imagesRepo: ImageArtifactsRepositoryContract;

  constructor({ imagesRepo }: { imagesRepo: ImageArtifactsRepositoryContract }) {
    super();
    this.imagesRepo = imagesRepo;
  }

  async create({
    appId,
    ownerId,
    image,
    isAnonymous,
  }: OwnedApp & {
    image: OciImage;
    isAnonymous: boolean;
    deploymentGrant: ArtifactUploadGrant | null;
  }): Promise<ImageArtifact> {
    if (publicImageRegistry(image.repository.split('/')[0] ?? '') === undefined) {
      throw new BadRequestError(
        `Supported public image registries: ${supportedPublicImageRegistries()}.`,
      );
    }
    return toImageArtifact(
      takenPlace(await this.imagesRepo.insert({ appId, ownerId, image, onlyOne: isAnonymous })),
    );
  }

  async find(input: OwnedApp & { artifactId: ArtifactId }): Promise<ImageArtifact | null> {
    const row = await this.imagesRepo.findById(input);
    return row === null ? null : toImageArtifact(row);
  }

  async list(input: OwnedApp): Promise<ImageArtifact[]> {
    return (await this.imagesRepo.listByApp(input)).map(toImageArtifact);
  }
}
