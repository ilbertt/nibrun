import { afterAll, beforeAll, expect, test } from 'bun:test';
import { withTypes } from '@ilbertt/bun-sqlgen';
import { Value } from '@sinclair/typebox/value';
import type { SQL } from 'bun';
import type { Queries } from '#db/queries.gen.ts';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { ArtifactsRepository } from '#repositories/artifacts.repository.ts';
import { ImageArtifactsRepository } from '#repositories/image-artifacts.repository.ts';
import { startTestDatabase, stopTestDatabase } from '#tests/support/database.ts';
import { createDeployedApp } from '#tests/support/deployed-app.ts';
import { TEST_HOST_ID } from '#tests/support/hosts.ts';
import { ociImage } from '#tests/support/oci-image.ts';

const DATABASE_TIMEOUT_MS = 180_000;
let sql: SQL;

beforeAll(async function startDatabase() {
  sql = await startTestDatabase();
}, DATABASE_TIMEOUT_MS);

afterAll(async function stopDatabase() {
  await stopTestDatabase(sql);
}, DATABASE_TIMEOUT_MS);

test('registry artifacts retain their source without claiming an uploaded object', async () => {
  const app = await createDeployedApp({ sql, name: 'registry-source', hostId: TEST_HOST_ID });
  const typed = withTypes<Queries>(sql);
  const images = new ImageArtifactsRepository(typed);
  const binaries = new ArtifactsRepository(typed);
  const inserted = await images.insert({ ...app, image: ociImage(), onlyOne: false });
  if (inserted.outcome !== 'created') {
    throw new Error('The image artifact was not created.');
  }
  const { row } = inserted;
  expect(row.oci_image_repository).toBe(ociImage().repository);
  expect(row.digest).toBe(ociImage().digest);
  expect((await images.listByApp(app)).map((item) => item.id)).toEqual([row.id]);
  expect(await binaries.findById({ ...app, artifactId: row.id })).toBeNull();
  expect(
    await images.findById({
      ...app,
      artifactId: row.id,
      ownerId: Value.Parse(OwnerIdSchema, 'another-owner'),
    }),
  ).toBeNull();
  expect(
    await images.listByApp({ ...app, ownerId: Value.Parse(OwnerIdSchema, 'another-owner') }),
  ).toEqual([]);
  const [stored] = await sql.unsafe(
    'SELECT size_bytes, object_key, original_file_name FROM nibrun.artifacts WHERE id = $1',
    [row.id],
  );
  expect(stored).toMatchObject({ size_bytes: null, object_key: null, original_file_name: null });
});
