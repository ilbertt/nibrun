import { stringEnum } from '@repo/typebox-extensions';
import { Type } from '@sinclair/typebox';
import { S3VolumeStorageSchema } from '#control/volume-storage.ts';
import { ByteSizeSchema, FilenameSchema, ObjectKeySchema, Sha256DigestSchema } from '#lib/wire.ts';
import {
  AppConfigSchema,
  AppHostnameSchema,
  IdleTimeoutMsSchema,
  TenantEnvironmentSchema,
} from '#schemas/app.ts';
import {
  ActivationGroupIdSchema,
  AppIdSchema,
  CheckpointIdSchema,
  DeploymentIdSchema,
  ExportIdSchema,
  HostIdSchema,
  VolumeIdSchema,
} from '#schemas/identifiers.ts';
import { OciImageSchema } from '#schemas/oci-image.ts';

/**
 * `on-request` is `running` with the microVM left out until something asks for it: the app is
 * reachable, its host answers for its hostnames, and the guest is brought up by the first request
 * that needs one. A world rather than a command, like the other two — what differs is only how
 * much of it is standing at any moment.
 *
 * A third value rather than a flag beside these, because it is the same question: what should be
 * true of this app. A suspended app is `stopped` whatever its activation policy says, which is
 * why that policy never has to travel separately.
 */
export const DESIRED_INSTANCE_STATES = ['running', 'on-request', 'stopped'] as const;
export const DesiredInstanceStateSchema = stringEnum(DESIRED_INSTANCE_STATES);
export type DesiredInstanceState = typeof DesiredInstanceStateSchema.static;
export const DESIRED_PRESENCE = ['present', 'absent'] as const;
export const DesiredPresenceSchema = stringEnum(DESIRED_PRESENCE);
export type DesiredPresence = typeof DesiredPresenceSchema.static;

/**
 * `filename` is what the uploader called the binary, and it exists because `objectKey` cannot
 * answer that: keys are assigned to avoid collisions, so they carry no name. Nothing on the
 * host boots from it — the guest execs a fixed path by boot contract — and its only use is the
 * name the binary takes inside an export, which is the one place a person sees it again.
 *
 * Required, because an upload nobody has completed is not deployable: by the time an artifact
 * appears here it has been named, so there is no nameless case for a host to handle.
 */
export const DesiredArtifactSchema = Type.Object({
  digest: Sha256DigestSchema,
  sizeBytes: ByteSizeSchema,
  objectKey: ObjectKeySchema,
  filename: FilenameSchema,
});

export type DesiredArtifact = typeof DesiredArtifactSchema.static;

const EXECUTABLE_ARTIFACT_KIND = 'executable';

export const DesiredExecutableArtifactSchema = Type.Object({
  ...DesiredArtifactSchema.properties,
  kind: Type.Literal(EXECUTABLE_ARTIFACT_KIND, { default: EXECUTABLE_ARTIFACT_KIND }),
});

export const DesiredRuntimeArtifactSchema = Type.Union([
  DesiredExecutableArtifactSchema,
  OciImageSchema,
]);
export type DesiredRuntimeArtifact = typeof DesiredRuntimeArtifactSchema.static;

const MAX_ACTIVE_INSTANCES = 0xffff_ffff;

export const DesiredActivationGroupSchema = Type.Object({
  id: ActivationGroupIdSchema,
  maxActive: Type.Integer({ minimum: 1, maximum: MAX_ACTIVE_INSTANCES }),
  eviction: Type.Object({ kind: Type.Literal('lru') }),
});
export type DesiredActivationGroup = typeof DesiredActivationGroupSchema.static;

export const DesiredInstanceSchema = Type.Object({
  appId: AppIdSchema,
  deploymentId: DeploymentIdSchema,
  volumeId: VolumeIdSchema,
  desiredState: DesiredInstanceStateSchema,
  activationGroup: Type.Optional(ActivationGroupIdSchema),
  // Only ever read for an `on-request` instance, and optional so a host is told nothing about
  // one it cannot act on — and so an api that predates this leaves a host on its own default
  // rather than stopping it converging.
  idleTimeoutMs: Type.Optional(IdleTimeoutMsSchema),
  artifact: DesiredRuntimeArtifactSchema,
  config: AppConfigSchema,
  // Carried down so the host can render its own routing config from the same state it boots
  // VMs with. The process that knows what is running is the process that writes the routing
  // config, which is what leaves no room for the two to drift.
  hostnames: Type.Array(AppHostnameSchema),
});

export type DesiredInstance = typeof DesiredInstanceSchema.static;

/**
 * `seed` is the archive the filesystem is created from, read at exactly one moment: the format. A
 * host that finds the device already formatted does nothing with it, which is what makes this
 * once-only without a second fact anywhere saying whether it has been applied.
 *
 * Absent is the ordinary case — a volume is created empty unless somebody uploaded something to
 * create it from.
 */
export const DesiredVolumeSchema = Type.Object({
  volumeId: VolumeIdSchema,
  appId: AppIdSchema,
  sizeBytes: ByteSizeSchema,
  desiredState: DesiredPresenceSchema,
  seed: Type.Optional(DesiredArtifactSchema),
  // Omitted by existing control planes, which leaves the host on shared storage.
  // Its producer must grant this host exclusive writer ownership of the configured bucket/prefix.
  storage: Type.Optional(S3VolumeStorageSchema),
});

export type DesiredVolume = typeof DesiredVolumeSchema.static;

export const DesiredCheckpointSchema = Type.Object({
  checkpointId: CheckpointIdSchema,
  volumeId: VolumeIdSchema,
  desiredState: DesiredPresenceSchema,
});

export type DesiredCheckpoint = typeof DesiredCheckpointSchema.static;

/**
 * A bundle the owning host should write, because it is the only party that can.
 *
 * The host has the tenant's device attached already, so it reads that one filesystem and no
 * other, in userspace and without mounting it. Asking the control plane to do it would mean
 * giving it access to tenant filesystems, and under a per-host storage layout that means access
 * to *every* tenant's, to serve one.
 *
 * `objectKey` is chosen by the control plane rather than the host: it is what the download URL
 * is signed against, and a key the control plane did not choose is one it would have to be told
 * before it could sign anything.
 *
 * `artifact` is carried here rather than joined from `instances`, because the moment an owner
 * most wants their data out is after they have stopped the app — and a stopped app has no
 * instance to take a binary from. Which binary belongs in the bundle is a fact the control
 * plane holds either way, so asking the host to infer it only made it inferrable less often.
 *
 * `environment` rides along for the same reason, and becomes the bundle's `.env`: what an owner
 * is handed has to run somewhere else, and a binary whose configuration stayed behind does not.
 *
 * Optional, and the distinction is the point: `{}` is an app that set no variables, and absent is
 * a control plane that cannot say which — an export taken before it recorded the config version,
 * or one whose values it could not open. The host writes no `.env` at all for the second, because
 * an empty one would answer a question nobody could answer. Absent is also what an api that
 * predates this field sends, which is what keeps a host that has already adopted it converging.
 */
export const DesiredExportSchema = Type.Object({
  exportId: ExportIdSchema,
  appId: AppIdSchema,
  volumeId: VolumeIdSchema,
  objectKey: ObjectKeySchema,
  artifact: DesiredRuntimeArtifactSchema,
  config: Type.Optional(Type.Pick(AppConfigSchema, ['httpPort', 'args'])),
  environment: Type.Optional(TenantEnvironmentSchema),
  desiredState: DesiredPresenceSchema,
});

export type DesiredExport = typeof DesiredExportSchema.static;

/**
 * The whole of what one host should be doing.
 *
 * `instances` is authoritative: a microVM running on the host and absent from this list is one
 * the host stops and forgets. `volumes` and `checkpoints` are not — they hold tenant data, so
 * removing one is only ever expressed by an explicit `absent`, never implied by a list
 * shrinking. A truncated response must not be able to delete a filesystem.
 *
 * The whole of it every time, and no version number beside it. Whether this differs from the
 * last one is a question the host answers by looking, which is cheaper than the control plane
 * reading everything here to decide whether to send it.
 */
export const HostDesiredStateSchema = Type.Object({
  hostId: HostIdSchema,
  activationGroups: Type.Array(DesiredActivationGroupSchema, { default: [] }),
  volumes: Type.Array(DesiredVolumeSchema),
  instances: Type.Array(DesiredInstanceSchema),
  checkpoints: Type.Array(DesiredCheckpointSchema),
  exports: Type.Array(DesiredExportSchema),
  // Omitted by older APIs: hosts must not reclaim deployment caches without an authoritative set.
  retainedArtifactDigests: Type.Optional(Type.Array(Sha256DigestSchema)),
});

export type HostDesiredState = typeof HostDesiredStateSchema.static;
