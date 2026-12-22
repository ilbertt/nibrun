import { exponentialBuckets, Histogram, Registry } from '@prometheus-io/client';
import type { SqliteOperation } from '@repo/protocol';
import type { HranaPipelineReqBody, HranaPipelineRespBody, HranaStreamResult } from '@repo/sqlite';
import { SQLITE_CATALOG_SQL } from '@repo/sqlite/catalog';

export const sqliteMetrics = new Registry();

const MS_PER_SECOND = 1000;
const SMALLEST_BUCKET_SECONDS = 1 / MS_PER_SECOND;
const BUCKET_GROWTH_FACTOR = 1.6;
const BUCKET_COUNT = 25;
const buckets = exponentialBuckets(SMALLEST_BUCKET_SECONDS, BUCKET_GROWTH_FACTOR, BUCKET_COUNT);

type PipelineKind = 'catalog' | 'query' | 'stream_control' | 'unclassified';
type PipelineOutcome = 'ok' | 'error' | 'aborted';

const pipelineDuration = new Histogram({
  name: 'nibrun_sqlite_pipeline_seconds',
  help: 'Control-plane SQLite pipeline handling time in seconds.',
  labelNames: ['kind', 'outcome'] as const,
  registers: [sqliteMetrics],
  buckets,
});

function pipelineResultFailed(result: HranaStreamResult): boolean {
  return (
    result.type === 'error' ||
    (result.response.type === 'batch' &&
      result.response.result.step_errors.some((error) => error !== null))
  );
}

const sqliteRelayDuration = new Histogram({
  name: 'nibrun_sqlite_relay_seconds',
  help: 'SQLite relay phase durations in seconds, grouped by operation.',
  labelNames: ['operation', 'phase'] as const,
  registers: [sqliteMetrics],
  buckets,
});

export function observeSqliteRelay({
  operation,
  phase,
  elapsedMs,
}: {
  operation: SqliteOperation['type'];
  phase: 'pickup' | 'round_trip' | 'host' | 'unclaimed' | 'unanswered';
  elapsedMs: number;
}): void {
  sqliteRelayDuration.observe({ operation, phase }, elapsedMs / MS_PER_SECOND);
}

export function sqlitePipelineTimer() {
  const startedAt = performance.now();
  let kind: PipelineKind = 'unclassified';
  return {
    classify({ requests }: HranaPipelineReqBody) {
      const work = requests.filter((request) => request.type !== 'close');
      const first = work[0];
      if (work.length === 1 && first?.type === 'execute' && first.stmt.sql === SQLITE_CATALOG_SQL) {
        kind = 'catalog';
      } else {
        kind = work.some((request) =>
          ['execute', 'batch', 'describe', 'sequence'].includes(request.type),
        )
          ? 'query'
          : 'stream_control';
      }
    },
    finish({
      response,
      signal,
    }: {
      response: HranaPipelineRespBody | undefined;
      signal: AbortSignal;
    }) {
      const outcome: PipelineOutcome = signal.aborted
        ? 'aborted'
        : response && !response.results.some(pipelineResultFailed)
          ? 'ok'
          : 'error';
      pipelineDuration.observe({ kind, outcome }, (performance.now() - startedAt) / MS_PER_SECOND);
    },
  };
}
