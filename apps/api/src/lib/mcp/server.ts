import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { MCP_TOOL_NAMES } from '@repo/api-constants';
import { Value } from '@sinclair/typebox/value';
import { OAuthClientIdSchema, OwnerIdSchema } from '#lib/api/identifiers.ts';
import { createLogger } from '#lib/logger.ts';
import { MCP_SERVER_INFO } from '#lib/mcp/server-info.ts';
import { DEPLOY_TO_NIBRUN_SKILL_URI, registerSkills } from '#lib/mcp/skills.ts';
import { MCP_TOOLS } from '#lib/mcp/tools/registry.ts';
import type { AppsService } from '#services/apps.service.ts';
import type { ArtifactsService } from '#services/artifacts.service.ts';
import type { DeploymentsService } from '#services/deployments.service.ts';
import type { FilesystemService } from '#services/filesystem.service.ts';
import type { ImageArtifactsService } from '#services/image-artifacts.service.ts';
import type { LogsService } from '#services/logs.service.ts';
import type { SqliteService } from '#services/sqlite.service.ts';

const logger = createLogger('mcp');

export function createMcpServerHandler(services: {
  appsService: AppsService;
  artifactsService: ArtifactsService;
  imageArtifactsService: ImageArtifactsService;
  deploymentsService: DeploymentsService;
  logsService: LogsService;
  filesystemService: FilesystemService;
  sqliteService: SqliteService;
}) {
  return createMcpHandler(
    function createServer(context) {
      const server = new McpServer(MCP_SERVER_INFO, {
        instructions: `Use ${MCP_TOOL_NAMES.listApps} to find an existing app and its ID. Before deploying, read ${DEPLOY_TO_NIBRUN_SKILL_URI} via resources/read. After requesting a deployment, check its state with ${MCP_TOOL_NAMES.getApp} and inspect startup output with ${MCP_TOOL_NAMES.readLogs}.`,
      });
      const ownerId = Value.Parse(OwnerIdSchema, context.authInfo?.extra?.ownerId);
      const clientId = Value.Parse(OAuthClientIdSchema, context.authInfo?.clientId);
      registerSkills({ server });
      const dependencies = { ...services, server, ownerId, clientId };
      for (const tool of MCP_TOOLS) {
        tool.register(dependencies);
      }
      return server;
    },
    {
      legacy: 'stateless',
      onerror(error) {
        logger.error('MCP request failed', error);
      },
    },
  );
}
