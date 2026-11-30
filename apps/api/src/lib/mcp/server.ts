import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { MCP_TOOL_NAMES } from '@repo/api-constants';
import { DASHBOARD_SITE, PRODUCT_NAME, WWW_SITE } from '@repo/global-constants';
import { Value } from '@sinclair/typebox/value';
import { OAuthClientIdSchema, OwnerIdSchema } from '#lib/api/identifiers.ts';
import { createLogger } from '#lib/logger.ts';
import { DEPLOY_TO_NIBRUN_SKILL_URI, registerSkills } from '#lib/mcp/skills.ts';
import { registerDeployAppTool } from '#lib/mcp/tools/deploy-app.ts';
import { registerGetAppTool } from '#lib/mcp/tools/get-app.ts';
import { registerListAppsTool } from '#lib/mcp/tools/list-apps.ts';
import { registerListFilesTool } from '#lib/mcp/tools/list-files.ts';
import { registerPrepareDeployTool } from '#lib/mcp/tools/prepare-deploy.ts';
import { registerQueryDatabaseTool } from '#lib/mcp/tools/query-database.ts';
import { registerReadLogsTool } from '#lib/mcp/tools/read-logs.ts';
import { registerUpdateAppTool } from '#lib/mcp/tools/update-app.ts';
import type { AppsService } from '#services/apps.service.ts';
import type { ArtifactsService } from '#services/artifacts.service.ts';
import type { DeploymentsService } from '#services/deployments.service.ts';
import type { FilesystemService } from '#services/filesystem.service.ts';
import type { LogsService } from '#services/logs.service.ts';
import type { SqliteService } from '#services/sqlite.service.ts';

const logger = createLogger('mcp');

export function createMcpServerHandler({
  appsService,
  artifactsService,
  deploymentsService,
  logsService,
  filesystemService,
  sqliteService,
}: {
  appsService: AppsService;
  artifactsService: ArtifactsService;
  deploymentsService: DeploymentsService;
  logsService: LogsService;
  filesystemService: FilesystemService;
  sqliteService: SqliteService;
}) {
  return createMcpHandler(
    function createServer(context) {
      const server = new McpServer(
        {
          name: PRODUCT_NAME,
          version: '0.1.0',
          title: `${PRODUCT_NAME} app hosting`,
          description:
            'Deploy Linux binaries as HTTPS services, manage app settings, inspect logs and files, and query SQLite databases on persistent app volumes.',
          websiteUrl: WWW_SITE.url,
          icons: [
            { src: `${DASHBOARD_SITE.url}/favicon.svg`, mimeType: 'image/svg+xml', sizes: ['any'] },
          ],
        },
        {
          instructions: `Use ${MCP_TOOL_NAMES.listApps} to find an existing app and its ID. Before deploying, read ${DEPLOY_TO_NIBRUN_SKILL_URI} via resources/read. After requesting a deployment, check its state with ${MCP_TOOL_NAMES.getApp} and inspect startup output with ${MCP_TOOL_NAMES.readLogs}.`,
        },
      );
      const ownerId = Value.Parse(OwnerIdSchema, context.authInfo?.extra?.ownerId);
      const clientId = Value.Parse(OAuthClientIdSchema, context.authInfo?.clientId);
      registerSkills({ server });
      registerListAppsTool({ server, appsService, ownerId });
      registerGetAppTool({ server, appsService, deploymentsService, ownerId });
      registerReadLogsTool({ server, appsService, deploymentsService, logsService, ownerId });
      registerDeployAppTool({
        server,
        appsService,
        artifactsService,
        deploymentsService,
        ownerId,
        clientId,
      });
      registerPrepareDeployTool({ server, appsService, artifactsService, ownerId });
      registerListFilesTool({
        server,
        appsService,
        deploymentsService,
        filesystemService,
        ownerId,
      });
      registerQueryDatabaseTool({ server, sqliteService, ownerId });
      registerUpdateAppTool({ server, deploymentsService, ownerId, clientId });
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
