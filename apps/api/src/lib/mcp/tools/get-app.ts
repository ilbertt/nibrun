import type { McpServer, StandardSchemaWithJSON } from '@modelcontextprotocol/server';
import { MCP_TOOL_NAMES } from '@repo/api-constants';
import { appUrl } from '@repo/app-ui';
import { Type } from '@sinclair/typebox';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { fromTypeBox } from '#lib/mcp/schema.ts';
import { ExistingAppIdSchema } from '#lib/mcp/tools/shared/app-id.ts';
import { handleToolResult } from '#lib/mcp/tools/shared/handle-tool-result.ts';
import { registerTool } from '#lib/mcp/tools/shared/register-tool.ts';
import { DeploymentResponseSchema } from '#routes/api/apps/[appId]/deployments/model.ts';
import { AppResponseSchema } from '#routes/api/apps/model.ts';
import type { AppsService } from '#services/apps.service.ts';
import type { DeploymentsService } from '#services/deployments.service.ts';

const inputSchema = fromTypeBox(
  Type.Object({ appId: ExistingAppIdSchema }, { additionalProperties: false }),
);
const outputSchema = fromTypeBox(
  Type.Object({
    app: {
      ...AppResponseSchema,
      description:
        'App identity, hostnames, runtime settings and usage. Environment values are redacted.',
    },
    currentDeployment: Type.Union([DeploymentResponseSchema, Type.Null()], {
      description:
        'The newest deployment, including pending, stopped or failed releases; null before the first deployment.',
    }),
    url: Type.String({
      format: 'uri',
      description:
        'The app’s public HTTPS URL, preferring an active custom domain. Availability depends on the app and deployment state.',
    }),
  }),
);

type GetAppInput = StandardSchemaWithJSON.InferOutput<typeof inputSchema>;
type GetAppOutput = StandardSchemaWithJSON.InferOutput<typeof outputSchema>;

export const getAppTool = {
  name: MCP_TOOL_NAMES.getApp,
  config: {
    title: 'Get application details',
    description:
      'Inspect an app in the connected account. app contains its settings and hostnames, with environment values redacted. currentDeployment gives the newest release and its state, or null before the first deployment. url is the preferred public HTTPS address.',
  },
  register: registerGetAppTool,
};

function registerGetAppTool({
  server,
  appsService,
  deploymentsService,
  ownerId,
}: {
  server: McpServer;
  appsService: AppsService;
  deploymentsService: DeploymentsService;
  ownerId: OwnerId;
}) {
  registerTool({
    server,
    name: getAppTool.name,
    config: {
      ...getAppTool.config,
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true,
      },
    },
    callback: handleToolResult(async function getApp({
      appId,
    }: GetAppInput): Promise<GetAppOutput> {
      const app = await appsService.get({ appId, ownerId });
      const currentDeployment = await deploymentsService.getLatestDeployment({ appId, ownerId });
      return {
        app,
        currentDeployment,
        url: appUrl(app.hostnames),
      };
    }),
  });
}
