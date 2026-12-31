/**
 * Generated from https://raw.githubusercontent.com/ilbertt/nibrunner/v2026.12.5/crates/protocol/schema/reported.schema.json
 * Run bun run --filter @repo/internal-scripts generate-nibrunner-types; do not edit.
 */

/**
 * a lowercase hex sha-256
 */
export type Sha256Digest = string;
/**
 * between 1 and 128 printable characters, without spaces
 */
export type Revision = string;
/**
 * an identifier
 */
export type AppId = string;
/**
 * The current condition preventing progress for the group.
 */
export type ActivationGroupBlockedReason =
  | 'all-busy'
  | 'pinned-capacity'
  | 'no-eviction'
  | 'unknown-occupancy'
  | 'minimum-residency'
  | 'minimum-idle'
  | 'snapshot-backoff';
/**
 * an identifier
 */
export type ActivationGroupId = string;
export type ActivationGroupConstraint = 'minIdleMs' | 'minResidencyMs';
export type ActivationGroupPolicy = 'lru' | 'fifo' | 'none';
export type ActivationGroupScope = 'host';
/**
 * an identifier
 */
export type CheckpointId = string;
export type StateMessage = string;
/**
 * an ISO 8601 instant with an offset
 */
export type Timestamp = string;
export type CheckpointState = 'pending' | 'ready' | 'deleted' | 'failed';
/**
 * an identifier
 */
export type VolumeId = string;
/**
 * an identifier
 */
export type DeploymentId = string;
export type CronCommand = string;
/**
 * Only complete `${NAME}` references are filled in for NAME in NIBRUN_HOSTNAME, NIBRUN_HTTP_PORT. Bare names, incomplete references and other dollar signs remain literal; complete references to unknown `NIBRUN_` names are refused.
 */
export type TenantValue = string;
export type CronSchedule = string;
/**
 * an identifier
 */
export type ExportId = string;
export type ExportState = 'pending' | 'preparing' | 'ready' | 'failed' | 'expired';
/**
 * an identifier
 */
export type HostId = string;
/**
 * an IPv4 address
 */
export type Ipv4Address = string;
export type HostPort = number;
/**
 * Why the last request to activate the deployment was refused.
 */
export type ActivationRefusalReason =
  | 'group-timeout'
  | 'group-queue-full'
  | 'host-memory'
  | 'snapshot-failed';
/**
 * How a tenant process ended: the code it exited with, or the signal that killed it.
 */
export type TenantExit =
  | {
      code: number;
    }
  | {
      signal: number;
    };
/**
 * Why a deployment is waiting before its first boot.
 */
export type PendingReason = 'activation-group-full';
export type InstanceState =
  | 'pending'
  | 'starting'
  | 'running'
  | 'unhealthy'
  | 'stopping'
  | 'stopped'
  | 'idle'
  | 'failed';
export type HostState = 'registering' | 'ready' | 'draining' | 'unreachable';
export type VolumeState = 'pending' | 'ready' | 'detached' | 'deleted' | 'failed';
/**
 * between 1 and 1024 characters
 */
export type ObjectKey = string;

/**
 * What one host is running, as the daemon last wrote it to `reported.json` in its
 * `paths.state_dir`.
 */
export interface HostReportedState {
  /**
   * The document this host is converging on, as `sha256sum` reads the file it came from.
   * Absent until one has been taken up. A control plane checks it against the write it made
   * to learn that this host is on that document rather than on the one before it — which is
   * what `instances` alone cannot say about a document that changed nothing about an app.
   */
  acceptedDigest?: Sha256Digest | null;
  /**
   * The `revision` that document named, if it named one — the control plane's own word for
   * what this host is converging on, beside the digest that is this host's.
   */
  acceptedRevision?: Revision | null;
  activationGroups?: ReportedActivationGroup[];
  allocatable: HostCapacity;
  capabilities?: HostCapabilities | null;
  capacity: HostCapacity1;
  checkpoints: ReportedCheckpoint[];
  cron: CronListing[] | null;
  exports: ReportedExport[];
  hostId: HostId;
  instances: ReportedInstance[];
  /**
   * Set when the last document this host was handed was refused — malformed, or not the
   * document this host reads — and cleared when a readable one is taken up. A control plane
   * that only reads this file learns from it that its last write did not land, and why.
   */
  message?: StateMessage | null;
  reportedAt: Timestamp;
  state: HostState;
  versions: HostVersions;
  volumes: ReportedVolume[];
  [k: string]: unknown;
}
export interface ReportedActivationGroup {
  activeAppIds: AppId[];
  blockedReason?: ActivationGroupBlockedReason | null;
  id: ActivationGroupId;
  maxActive: number;
  /**
   * Active and reserved members together exceed `maxActive`.
   */
  overCapacity: boolean;
  /**
   * Members entitled to capacity, which can include active and reserved members.
   */
  pinnedAppIds: AppId[];
  /**
   * Members with a startup reservation. Disjoint from `activeAppIds`.
   */
  reservedAppIds: AppId[];
  /**
   * Distinct queued members in scheduling order.
   */
  waitingAppIds: AppId[];
  [k: string]: unknown;
}
/**
 * What is left once every booted app is taken off.
 */
export interface HostCapacity {
  cacheBytes: number;
  memoryMib: number;
  vcpuCount: number;
  [k: string]: unknown;
}
export interface HostCapabilities {
  activationGroups?: ActivationGroupCapability | null;
  [k: string]: unknown;
}
export interface ActivationGroupCapability {
  constraints: ActivationGroupConstraint[];
  /**
   * Whether this host currently accepts and enforces activation groups.
   */
  enabled: boolean;
  policies: ActivationGroupPolicy[];
  scope: ActivationGroupScope;
  version: number;
  [k: string]: unknown;
}
/**
 * What the machine has.
 */
export interface HostCapacity1 {
  cacheBytes: number;
  memoryMib: number;
  vcpuCount: number;
  [k: string]: unknown;
}
export interface ReportedCheckpoint {
  checkpointId: CheckpointId;
  message?: StateMessage | null;
  readyAt?: Timestamp | null;
  reference?: StateMessage | null;
  state: CheckpointState;
  volumeId: VolumeId;
  [k: string]: unknown;
}
export interface CronListing {
  appId: AppId;
  deploymentId: DeploymentId;
  enabled: boolean;
  jobs: RegisteredCronJob[];
  timeZone: string;
  [k: string]: unknown;
}
export interface RegisteredCronJob {
  command: CronCommand;
  environment?: TenantEnvironment | null;
  jobId: string;
  nextRunAt: Timestamp | null;
  schedule: CronSchedule;
  [k: string]: unknown;
}
export interface TenantEnvironment {
  [k: string]: TenantValue;
}
export interface ReportedExport {
  checkpointId?: CheckpointId | null;
  exportId: ExportId;
  message?: StateMessage | null;
  readyAt?: Timestamp | null;
  sizeBytes?: number | null;
  state: ExportState;
  [k: string]: unknown;
}
export interface ReportedInstance {
  appId: AppId;
  compute: ComputeUsage | null;
  /**
   * When the instance first became what the document asks of it, for the `deploymentId` and
   * `desiredState` it now carries. Absent while it is still on its way there, and for a
   * deployment this host was not there to see arrive.
   */
  convergedAt?: Timestamp | null;
  deploymentId: DeploymentId;
  guestIpv4?: Ipv4Address | null;
  hostPort?: HostPort | null;
  /**
   * The latest refusal for this `deploymentId`.
   */
  lastActivationRefusal?: ReportedActivationRefusal | null;
  lastExitCode?: number | null;
  /**
   * The last of those restarts. Absent until there has been one.
   */
  lastRestart?: ReportedRestart | null;
  /**
   * The layers the running microVM was booted from, bottom first. Empty until one has been.
   */
  layerDigests?: Sha256Digest[];
  message?: StateMessage | null;
  pendingReason?: PendingReason | null;
  /**
   * Times the supervisor inside the guest has restarted the tenant since this host last booted
   * the app afresh. A restore from a snapshot keeps the count; a cold boot starts it over.
   */
  restartCount: number;
  startedAt?: Timestamp | null;
  state: InstanceState;
  /**
   * When this host first observed the deployment pass its configured readiness check.
   * Retained across later state changes for that deployment.
   */
  validatedAt?: Timestamp | null;
  [k: string]: unknown;
}
export interface ComputeUsage {
  cpuShare?: number | null;
  measuredAt: Timestamp;
  memoryTotalBytes: number;
  memoryUsedBytes: number;
  [k: string]: unknown;
}
export interface ReportedActivationRefusal {
  at: Timestamp;
  reason: ActivationRefusalReason;
  [k: string]: unknown;
}
/**
 * A tenant restart as the host heard of it: what the guest said, and when it said it.
 */
export interface ReportedRestart {
  at: Timestamp;
  /**
   * 1 for the first restart since the tenant last stayed up long enough to earn its budget
   * back, up to `budget`.
   */
  attempt: number;
  backoffMs: number;
  budget: number;
  exit: TenantExit;
  reason: StateMessage;
  [k: string]: unknown;
}
export interface HostVersions {
  agent: string;
  firecracker: string;
  guestImage: string;
  zerofs: string;
  [k: string]: unknown;
}
export interface ReportedVolume {
  appId: AppId;
  devicePath?: string | null;
  message?: StateMessage | null;
  sizeBytes: number;
  state: VolumeState;
  storagePrefix?: ObjectKey | null;
  usage: FilesystemUsage | null;
  volumeId: VolumeId;
  [k: string]: unknown;
}
export interface FilesystemUsage {
  measuredAt: Timestamp;
  totalBytes: number;
  usedBytes: number;
  [k: string]: unknown;
}
