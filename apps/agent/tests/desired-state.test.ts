import { expect, test } from 'bun:test';
import {
  ActivationGroupIdSchema,
  AppIdSchema,
  ExportIdSchema,
  SecretStringSchema,
  VolumeIdSchema,
} from '@repo/protocol';
import { Value } from '@sinclair/typebox/value';
import { emptyDataArchive } from '#artifact.ts';
import { nibrunnerDesiredState } from '#desired-state.ts';
import {
  artifact,
  desiredCheckpoint,
  desiredExport,
  desiredInstance,
  desiredState,
  desiredVolume,
} from '#tests/support/fixtures.ts';
import { s3Storage } from '#tests/support/s3-storage.ts';

test.each(['on-request', 'running', 'stopped'] as const)(
  '%s instances keep their activation mode and group membership',
  (mode) => {
    const instance = desiredInstance({ desiredState: mode });
    const desired = desiredState({ instances: [instance] });
    const converted = nibrunnerDesiredState({ desired, revision: 'grouped' });
    expect(converted.activationGroups).toEqual(desired.activationGroups);
    expect(converted.instances[0]?.desiredState).toBe(mode);
    expect(converted.instances[0]?.activationGroup).toBe(instance.activationGroup);
  },
);

test('running and on-request instances share the group supplied by the API', () => {
  const activationGroup = Value.Parse(ActivationGroupIdSchema, 'shared');
  const desired = desiredState({
    activationGroups: [{ id: activationGroup, maxActive: 2, eviction: { kind: 'lru' } }],
    instances: [
      desiredInstance({ desiredState: 'running', activationGroup }),
      desiredInstance({
        appId: Value.Parse(AppIdSchema, 'second'),
        desiredState: 'on-request',
        activationGroup,
      }),
    ],
  });
  const converted = nibrunnerDesiredState({ desired, revision: 'grouped' });
  expect(converted.activationGroups).toEqual(desired.activationGroups);
  expect(converted.instances).toMatchObject([
    { desiredState: 'running', activationGroup },
    { desiredState: 'on-request', activationGroup },
  ]);
});

test('an empty initialization archive creates data under /app/data without wrapping argv', async () => {
  const desired = desiredState({ volumes: [desiredVolume()], instances: [desiredInstance()] });
  const converted = nibrunnerDesiredState({ desired, revision: 'revision-1' });
  const archive = emptyDataArchive();
  expect(converted.volumes[0]?.storage).toBeNull();
  expect((await new Bun.Archive(archive.bytes).files()).size).toBe(0);
  expect(converted.volumes[0]?.initialContents).toEqual({
    digest: archive.digest,
    objectKey: archive.objectKey,
    destinationPath: '/app/data',
  });
  expect(converted.instances[0]?.config.command.program).toBe('/mnt/artifact/server');
  expect(converted.instances[0]?.config.command.args).toEqual(desired.instances[0]?.config.args);
  expect(nibrunnerDesiredState({ desired, revision: 'revision-1' })).toEqual(converted);
});

test('seed archives target the data directory rather than the overlay root', () => {
  const seed = artifact();
  const volume = desiredVolume({ seed });
  const converted = nibrunnerDesiredState({
    desired: desiredState({ volumes: [volume] }),
    revision: 'seed',
  });
  expect(converted.volumes[0]?.initialContents).toEqual({
    digest: seed.digest,
    objectKey: seed.digest,
    destinationPath: '/app/data',
  });
  expect(converted.volumes[0]?.sizeBytes).toBe(volume.sizeBytes);
});

test('host ownership, explicit volume deletion and checkpoint identity remain authoritative', () => {
  const checkpoint = desiredCheckpoint();
  const volume = desiredVolume({ desiredState: 'absent' });
  const desired = desiredState({ volumes: [volume], checkpoints: [checkpoint] });
  const converted = nibrunnerDesiredState({ desired, revision: 'delete' });
  expect(converted.hostId).toBe(desired.hostId);
  expect(converted.revision).toBe('delete');
  expect(converted.volumes[0]?.desiredState).toBe('absent');
  expect(converted.volumes[0]?.volumeId).toBe(volume.volumeId);
  expect(converted.checkpoints).toEqual([checkpoint]);
  expect(nibrunnerDesiredState({ desired: desiredState(), revision: 'empty' }).volumes).toEqual([]);
});

test.each([
  { kind: 'anonymous' },
  { kind: 'access-key', accessKeyId: 'access', secretAccessKey: 'secret' },
  { kind: 'session', accessKeyId: 'access', secretAccessKey: 'secret', sessionToken: 'token' },
])('a customer volume carries its $kind credentials through provisioning and deletion', (auth) => {
  for (const desiredStateValue of ['present', 'absent'] as const) {
    const storage = s3Storage({ prefix: 'apps/customer/', region: undefined, auth });
    const volume = desiredVolume({ storage, desiredState: desiredStateValue });
    const converted = nibrunnerDesiredState({
      desired: desiredState({ volumes: [volume] }),
      revision: 'customer',
    });
    expect(converted.volumes[0]).toMatchObject({
      storage: { ...storage, prefix: 'apps/customer', region: null },
      desiredState: desiredStateValue,
    });
  }
});

test('a customer signing region is passed to the engine unchanged', () => {
  const storage = s3Storage({ region: 'auto' });
  const desired = desiredState({ volumes: [desiredVolume({ storage })] });
  expect(nibrunnerDesiredState({ desired, revision: 'auto' }).volumes[0]?.storage).toEqual({
    ...storage,
    region: 'auto',
  });
});

test('native exports retain configuration but use private local keys without the executable', () => {
  const item = desiredExport({
    environment: { DATABASE_PATH: Value.Parse(SecretStringSchema, 'data/app.db') },
  });
  const converted = nibrunnerDesiredState({
    desired: desiredState({ exports: [item] }),
    revision: 'export',
  });
  expect(converted.exports).toEqual([
    {
      exportId: item.exportId,
      appId: item.appId,
      volumeId: item.volumeId,
      desiredState: item.desiredState,
      format: 'directory',
      environment: item.environment,
      objectKey: `${item.exportId}.export`,
    },
  ]);
});

test('only the oldest pending export reaches the engine while acknowledgements remain visible', () => {
  const oldest = desiredExport({ exportId: Value.Parse(ExportIdSchema, 'export-1') });
  const queued = desiredExport({ exportId: Value.Parse(ExportIdSchema, 'export-2') });
  const absent = desiredExport({
    exportId: Value.Parse(ExportIdSchema, 'export-0'),
    desiredState: 'absent',
  });
  const converted = nibrunnerDesiredState({
    desired: desiredState({ exports: [queued, absent, oldest] }),
    revision: 'queued',
  });
  expect(converted.exports.map((item) => item.exportId)).toEqual([
    absent.exportId,
    oldest.exportId,
  ]);
  expect(converted.exports.every((item) => item.format === 'directory')).toBe(true);
  const next = nibrunnerDesiredState({
    desired: desiredState({ exports: [queued, absent, { ...oldest, desiredState: 'absent' }] }),
    revision: 'acknowledged',
  });
  expect(next.exports.filter((item) => item.desiredState === 'present')).toMatchObject([
    { exportId: queued.exportId },
  ]);
});

test('a completed export does not block a customer volume migration', () => {
  const customerVolume = desiredVolume({ storage: s3Storage({}) });
  const completed = desiredExport({ desiredState: 'absent' });
  const otherVolume = desiredVolume({
    appId: Value.Parse(AppIdSchema, 'app-2'),
    volumeId: Value.Parse(VolumeIdSchema, 'vol-2'),
  });
  const otherCompleted = desiredExport({
    appId: otherVolume.appId,
    volumeId: otherVolume.volumeId,
    exportId: Value.Parse(ExportIdSchema, 'export-2'),
    desiredState: 'absent',
  });
  const desired = desiredState({
    volumes: [customerVolume, otherVolume],
    exports: [completed, otherCompleted],
  });
  const converted = nibrunnerDesiredState({ desired, revision: 'customer-migration' });
  expect(converted.volumes[0]?.storage).not.toBeNull();
  expect(converted.exports.map((item) => item.exportId)).toEqual([otherCompleted.exportId]);
});
