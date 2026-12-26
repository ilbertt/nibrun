import type { McpServer, StandardSchemaWithJSON, ToolCallback } from '@modelcontextprotocol/server';
import { MCP_TOOL_NAMES } from '@repo/api-constants';
import { HranaStmtResultSchema, HranaStmtSchema } from '@repo/sqlite';
import { Type } from '@sinclair/typebox';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { SqliteConnectionSchema } from '#lib/api/sqlite-connection.ts';
import { fromTypeBox } from '#lib/mcp/schema.ts';
import { ExistingAppIdSchema } from '#lib/mcp/tools/shared/app-id.ts';
import { handleToolResult } from '#lib/mcp/tools/shared/handle-tool-result.ts';
import { registerTool } from '#lib/mcp/tools/shared/register-tool.ts';
import { sqliteRequestSignal } from '#lib/sqlite/http.ts';
import type { SqliteService } from '#services/sqlite.service.ts';

const inputSchema = fromTypeBox(
  Type.Object(
    {
      appId: ExistingAppIdSchema,
      sqlite_file_path: SqliteConnectionSchema.properties.sqlite_file_path,
      sql: Type.Extract(Type.Required(HranaStmtSchema).properties.sql, Type.String(), {
        description:
          'Read-only SQLite statement to execute. Use placeholders for values supplied through args or named_args.',
      }),
      ...Type.Pick(HranaStmtSchema, ['args', 'named_args']).properties,
    },
    { additionalProperties: false },
  ),
);
const outputSchema = fromTypeBox(Type.Object({ result: HranaStmtResultSchema }));

type QueryDatabaseInput = StandardSchemaWithJSON.InferOutput<typeof inputSchema>;
type QueryDatabaseOutput = StandardSchemaWithJSON.InferOutput<typeof outputSchema>;

export const queryDatabaseTool = {
  name: MCP_TOOL_NAMES.queryDatabase,
  config: {
    title: 'Query nibrun database',
    description:
      'Execute one read-only SQL statement against a SQLite file on an app owned by your connected nibrun account. The running deployment and database connection are selected automatically. A saved connection is created if needed. result.cols describes the columns in order, and each array in result.rows contains their typed values in that order. result.affected_row_count and result.last_insert_rowid carry the affected row count and last insert row ID.',
  },
  register: registerQueryDatabaseTool,
};

function registerQueryDatabaseTool({
  server,
  sqliteService,
  ownerId,
}: {
  server: McpServer;
  sqliteService: SqliteService;
  ownerId: OwnerId;
}) {
  registerTool({
    server,
    name: queryDatabaseTool.name,
    config: {
      ...queryDatabaseTool.config,
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true,
      },
    },
    callback: handleToolResult(async function queryDatabase(
      ...[{ appId, sqlite_file_path, ...stmt }, context]: [
        QueryDatabaseInput,
        Parameters<ToolCallback<typeof inputSchema>>[1],
      ]
    ): Promise<QueryDatabaseOutput> {
      return {
        result: await sqliteService.query({
          appId,
          ownerId,
          sqlite_file_path,
          stmt,
          signal: sqliteRequestSignal(context.mcpReq),
        }),
      };
    }),
  });
}
