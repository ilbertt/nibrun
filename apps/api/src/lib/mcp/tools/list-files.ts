import type { McpServer, StandardSchemaWithJSON, ToolCallback } from '@modelcontextprotocol/server';
import { MCP_TOOL_NAMES } from '@repo/api-constants';
import { AppIdSchema, DirectoryListingSchema, GUEST_PATH_ROOT } from '@repo/protocol';
import { Type } from '@sinclair/typebox';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { NotFoundError } from '#lib/errors.ts';
import { DIRECTORY_READ_TIMEOUT_MS } from '#lib/filesystem/timeouts.ts';
import { fromTypeBox } from '#lib/mcp/schema.ts';
import { handleToolResult } from '#lib/mcp/tools/shared/handle-tool-result.ts';
import { registerTool } from '#lib/mcp/tools/shared/register-tool.ts';
import { ReadDirectoryQuerySchema } from '#routes/api/apps/[appId]/deployments/[deploymentId]/filesystem/model.ts';
import type { AppsService } from '#services/apps.service.ts';
import type { DeploymentsService } from '#services/deployments.service.ts';
import type { FilesystemService } from '#services/filesystem.service.ts';

const inputSchema = fromTypeBox(
  Type.Object(
    {
      appId: {
        ...AppIdSchema,
        description: `Choose the app whose volume you want to browse from ${MCP_TOOL_NAMES.listApps} and pass its id value unchanged.`,
      },
      path: {
        ...ReadDirectoryQuerySchema.properties.path,
        description: `Use a path from the root of the app’s persistent volume. For example, pass /uploads to list the app’s data/uploads directory. Omit path to list the volume root (${GUEST_PATH_ROOT}).`,
      },
    },
    { additionalProperties: false },
  ),
);
const outputSchema = fromTypeBox(DirectoryListingSchema);

type ListFilesOutput = StandardSchemaWithJSON.InferOutput<typeof outputSchema>;

export const listFilesTool = {
  name: MCP_TOOL_NAMES.listFiles,
  config: {
    title: 'List application files',
    description:
      'List one directory on an app’s persistent data volume using its newest deployment, including pending, stopped or failed releases. The result identifies the directory in path. Each item in entries gives a name, kind, sizeBytes and modifiedAt. When truncated is true, the listing is incomplete. Only immediate entries are listed. Requires a deployment and a response from the host holding the volume.',
  },
  register: registerListFilesTool,
};

function registerListFilesTool({
  server,
  appsService,
  deploymentsService,
  filesystemService,
  ownerId,
}: {
  server: McpServer;
  appsService: AppsService;
  deploymentsService: DeploymentsService;
  filesystemService: FilesystemService;
  ownerId: OwnerId;
}) {
  registerTool({
    server,
    name: listFilesTool.name,
    config: {
      ...listFilesTool.config,
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true,
      },
    },
    callback: handleToolResult(async function listFiles(
      ...[
        { appId, path },
        {
          mcpReq: { signal },
        },
      ]: Parameters<ToolCallback<typeof inputSchema>>
    ): Promise<ListFilesOutput> {
      await appsService.get({ appId, ownerId });
      const deployment = await deploymentsService.getLatestDeployment({ appId, ownerId });
      if (!deployment) {
        throw new NotFoundError('Deployment not found.');
      }
      return filesystemService.readDirectory({
        appId,
        deploymentId: deployment.id,
        ownerId,
        path: path ?? GUEST_PATH_ROOT,
        signal: AbortSignal.any([signal, AbortSignal.timeout(DIRECTORY_READ_TIMEOUT_MS)]),
      });
    }),
  });
}
