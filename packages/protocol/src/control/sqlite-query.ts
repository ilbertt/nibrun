import {
  HranaPipelineReqBodySchema,
  HranaPipelineRespBodySchema,
  SQLITE_MAX_ERROR_MESSAGE_LENGTH,
} from '@repo/sqlite';
import { Type } from '@sinclair/typebox';
import { GuestPathSchema } from '#schemas/filesystem.ts';
import {
  AppIdSchema,
  DeploymentIdSchema,
  SqliteQueryIdSchema,
  SqliteSessionIdSchema,
} from '#schemas/identifiers.ts';

const MAX_SERVED_DEPLOYMENTS = 200;
const MAX_ERROR_CODE_LENGTH = 128;

export const SqliteOperationSchema = Type.Union([
  Type.Object({ type: Type.Literal('open'), path: GuestPathSchema }),
  Type.Object({ type: Type.Literal('pipeline'), body: HranaPipelineReqBodySchema }),
  Type.Object({ type: Type.Literal('close') }),
]);
export type SqliteOperation = typeof SqliteOperationSchema.static;

export const SqliteQuerySchema = Type.Object({
  queryId: SqliteQueryIdSchema,
  appId: AppIdSchema,
  deploymentId: DeploymentIdSchema,
  sessionId: SqliteSessionIdSchema,
  operation: SqliteOperationSchema,
});
export type SqliteQuery = typeof SqliteQuerySchema.static;

export const SqliteQueryRequestSchema = Type.Object({
  servedDeployments: Type.Array(Type.Pick(SqliteQuerySchema, ['appId', 'deploymentId']), {
    maxItems: MAX_SERVED_DEPLOYMENTS,
  }),
});
export type SqliteQueryRequest = typeof SqliteQueryRequestSchema.static;

export const SqliteQueryResponseSchema = Type.Union([
  Type.Object({ result: Type.Literal('none') }),
  Type.Object({ result: Type.Literal('query'), query: SqliteQuerySchema }),
]);
export type SqliteQueryResponse = typeof SqliteQueryResponseSchema.static;

export const SqliteOutcomeSchema = Type.Union([
  Type.Object({ status: Type.Literal('opened') }),
  Type.Object({ status: Type.Literal('pipelined'), result: HranaPipelineRespBodySchema }),
  Type.Object({ status: Type.Literal('closed') }),
  Type.Object({
    status: Type.Literal('failed'),
    code: Type.String({ maxLength: MAX_ERROR_CODE_LENGTH }),
    message: Type.String({ maxLength: SQLITE_MAX_ERROR_MESSAGE_LENGTH }),
  }),
]);
export type SqliteOutcome = typeof SqliteOutcomeSchema.static;

export const SqliteQueryResultSchema = Type.Object({
  queryId: SqliteQueryIdSchema,
  outcome: SqliteOutcomeSchema,
  processingMs: Type.Optional(Type.Number({ minimum: 0 })),
});
export type SqliteQueryResult = typeof SqliteQueryResultSchema.static;
