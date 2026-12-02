import {
  DesiredExecutableArtifactSchema,
  type DesiredRuntimeArtifact,
  OciImageSchema,
} from '@repo/protocol';
import { Value } from '@sinclair/typebox/value';
import type { Queries } from '#db/queries.gen.ts';

type ArtifactColumns = Pick<
  Queries['SelectDesiredDeployments'],
  | 'digest'
  | 'size_bytes'
  | 'object_key'
  | 'original_file_name'
  | 'oci_image_repository'
  | 'oci_image_program'
  | 'oci_image_working_directory'
>;

export function runtimeArtifactOf(row: ArtifactColumns): DesiredRuntimeArtifact {
  return row.oci_image_repository === null
    ? Value.Parse(DesiredExecutableArtifactSchema, {
        kind: 'executable',
        digest: row.digest,
        sizeBytes: Number(row.size_bytes),
        objectKey: row.object_key,
        filename: row.original_file_name,
      })
    : Value.Parse(OciImageSchema, {
        kind: 'oci',
        digest: row.digest,
        repository: row.oci_image_repository,
        program: row.oci_image_program,
        workingDirectory: row.oci_image_working_directory,
      });
}
