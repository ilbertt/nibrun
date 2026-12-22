import {
  type HostId,
  type SqliteOutcome,
  type SqliteQuery,
  type SqliteQueryId,
  SqliteQueryIdSchema,
  type SqliteQueryRequest,
  type SqliteQueryResult,
} from '@repo/protocol';
import { Value } from '@sinclair/typebox/value';
import { TooManyRequestsError } from '#lib/errors.ts';
import { observeSqliteRelay } from '#lib/sqlite/metrics.ts';

const MAX_PENDING_QUERIES = 1024;
const MAX_PARKED_HOSTS = 1024;

type Answer = { outcome: SqliteOutcome; hostId: HostId };
type Pending = {
  readonly query: SqliteQuery;
  readonly targetHostId: HostId;
  readonly queuedAt: number;
  readonly settle: (answer: Answer) => void;
  claim: { hostId: HostId; at: number } | undefined;
};
type Host = SqliteQueryRequest & {
  readonly hostId: HostId;
  readonly hand: (query: SqliteQuery) => void;
};

// SQL operations are never coalesced or replayed; each caller owns exactly one exchange.
export class PendingSqliteQueries {
  readonly #queries = new Map<SqliteQueryId, Pending>();
  readonly #hosts = new Set<Host>();

  open({
    targetHostId,
    signal,
    ...input
  }: Omit<SqliteQuery, 'queryId'> & { targetHostId: HostId; signal: AbortSignal }) {
    if (this.#queries.size >= MAX_PENDING_QUERIES) {
      throw new TooManyRequestsError('Too many SQLite operations are pending.');
    }
    const query = { ...input, queryId: Value.Parse(SqliteQueryIdSchema, crypto.randomUUID()) };
    const { promise, resolve, reject } = Promise.withResolvers<Answer>();
    const queries = this.#queries;

    function abandon() {
      queries.delete(query.queryId);
      observeSqliteRelay({
        operation: query.operation.type,
        phase: pending.claim ? 'unanswered' : 'unclaimed',
        elapsedMs: performance.now() - (pending.claim?.at ?? pending.queuedAt),
      });
      reject(signal.reason);
    }
    function settle(answer: Answer) {
      signal.removeEventListener('abort', abandon);
      resolve(answer);
    }

    const pending: Pending = {
      query,
      targetHostId,
      settle,
      queuedAt: performance.now(),
      claim: undefined,
    };
    queries.set(query.queryId, pending);
    signal.addEventListener('abort', abandon, { once: true });
    if (signal.aborted) {
      abandon();
    } else {
      this.#offer(pending);
    }
    return { queryId: query.queryId, answered: promise };
  }

  claim({
    signal,
    ...input
  }: SqliteQueryRequest & { hostId: HostId; signal: AbortSignal }): Promise<
    SqliteQuery | undefined
  > {
    for (const pending of this.#queries.values()) {
      if (eligible({ pending, host: input })) {
        recordClaim({ pending, hostId: input.hostId });
        return Promise.resolve(pending.query);
      }
    }
    if (signal.aborted) {
      return Promise.resolve(undefined);
    }
    if (this.#hosts.size >= MAX_PARKED_HOSTS) {
      throw new TooManyRequestsError('Too many SQLite hosts are waiting.');
    }
    const { promise, resolve } = Promise.withResolvers<SqliteQuery | undefined>();
    const hosts = this.#hosts;
    const host: Host = {
      ...input,
      hand(query) {
        signal.removeEventListener('abort', leave);
        resolve(query);
      },
    };
    function leave() {
      hosts.delete(host);
      resolve(undefined);
    }
    hosts.add(host);
    signal.addEventListener('abort', leave, { once: true });
    return promise;
  }

  answer({
    hostId,
    queryId,
    outcome,
    processingMs,
  }: SqliteQueryResult & { hostId: HostId }): boolean {
    const pending = this.#queries.get(queryId);
    if (!pending || pending.claim?.hostId !== hostId) {
      return false;
    }
    const operation = pending.query.operation.type;
    observeSqliteRelay({
      operation,
      phase: 'round_trip',
      elapsedMs: performance.now() - pending.claim.at,
    });
    if (processingMs !== undefined && Number.isFinite(processingMs)) {
      observeSqliteRelay({ operation, phase: 'host', elapsedMs: processingMs });
    }
    this.#queries.delete(queryId);
    pending.settle({ hostId, outcome });
    return true;
  }

  #offer(pending: Pending): void {
    for (const host of this.#hosts) {
      if (eligible({ pending, host })) {
        this.#hosts.delete(host);
        recordClaim({ pending, hostId: host.hostId });
        host.hand(pending.query);
        return;
      }
    }
  }
}

function recordClaim({ pending, hostId }: { pending: Pending; hostId: HostId }): void {
  const at = performance.now();
  pending.claim = { hostId, at };
  observeSqliteRelay({
    operation: pending.query.operation.type,
    phase: 'pickup',
    elapsedMs: at - pending.queuedAt,
  });
}

function eligible({
  pending,
  host,
}: {
  pending: Pending;
  host: SqliteQueryRequest & { hostId: HostId };
}): boolean {
  return (
    pending.claim === undefined &&
    pending.targetHostId === host.hostId &&
    host.servedDeployments.some(function matches(deployment) {
      return (
        deployment.appId === pending.query.appId &&
        deployment.deploymentId === pending.query.deploymentId
      );
    })
  );
}
