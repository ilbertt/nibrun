import type { McpServer, StandardSchemaWithJSON, ToolCallback } from '@modelcontextprotocol/server';
import { DEFAULT_LOG_TIMERANGE, MCP_TOOL_NAMES } from '@repo/api-constants';
import { TenantLogRecordSchema } from '@repo/protocol';
import { Type } from '@sinclair/typebox';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { fromTypeBox } from '#lib/mcp/schema.ts';
import { ExistingAppIdSchema } from '#lib/mcp/tools/shared/app-id.ts';
import { handleToolResult } from '#lib/mcp/tools/shared/handle-tool-result.ts';
import { registerTool } from '#lib/mcp/tools/shared/register-tool.ts';
import { StreamLogsQuerySchema } from '#routes/api/apps/[appId]/deployments/[deploymentId]/logs/model.ts';
import type { AppsService } from '#services/apps.service.ts';
import type { DeploymentsService } from '#services/deployments.service.ts';
import type { LogsService } from '#services/logs.service.ts';

const inputSchema = fromTypeBox(
  Type.Object(
    {
      appId: ExistingAppIdSchema,
      timerange: StreamLogsQuerySchema.properties.timerange,
    },
    { additionalProperties: false },
  ),
);
const outputSchema = fromTypeBox(
  Type.Object({
    logs: Type.Array(TenantLogRecordSchema, {
      description:
        'Stored output in chronological order. Read _time for the timestamp, stream for the source and _msg for the text.',
    }),
  }),
);

type ReadLogsOutput = StandardSchemaWithJSON.InferOutput<typeof outputSchema>;

export const readLogsTool = {
  name: MCP_TOOL_NAMES.readLogs,
  config: {
    title: 'Read deployment logs',
    description:
      'Read stored stdout and stderr for the newest deployment, including pending, stopped or failed releases. Returns a snapshot in logs, ordered chronologically and empty before the first deployment.',
  },
  register: registerReadLogsTool,
};

function registerReadLogsTool({
  server,
  appsService,
  deploymentsService,
  logsService,
  ownerId,
}: {
  server: McpServer;
  appsService: AppsService;
  deploymentsService: DeploymentsService;
  logsService: LogsService;
  ownerId: OwnerId;
}) {
  registerTool({
    server,
    name: readLogsTool.name,
    config: {
      ...readLogsTool.config,
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true,
      },
    },
    callback: handleToolResult(async function readLogs(
      ...[
        { appId, timerange },
        {
          mcpReq: { signal },
        },
      ]: Parameters<ToolCallback<typeof inputSchema>>
    ): Promise<ReadLogsOutput> {
      await appsService.get({ appId, ownerId });
      const deployment = await deploymentsService.getLatestDeployment({ appId, ownerId });
      if (!deployment) {
        return { logs: [] };
      }
      const records = await logsService.openStream({
        appId,
        deploymentId: deployment.id,
        ownerId,
        timerange: timerange ?? DEFAULT_LOG_TIMERANGE,
        follow: false,
        signal,
      });
      const logs: ReadLogsOutput['logs'] = [];
      for await (const record of records) {
        logs.push(record);
      }
      return { logs };
    }),
  });
}
