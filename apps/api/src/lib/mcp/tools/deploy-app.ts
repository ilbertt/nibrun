import type { McpServer, StandardSchemaWithJSON, ToolCallback } from '@modelcontextprotocol/server';
import { MCP_TOOL_NAMES } from '@repo/api-constants';
import { appUrl } from '@repo/app-ui';
import { type AppId, FilenameSchema } from '@repo/protocol';
import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import { McpDeploymentSchema } from '#lib/api/deployment.ts';
import { ArtifactIdSchema, type OAuthClientId, type OwnerId } from '#lib/api/identifiers.ts';
import { fromTypeBox } from '#lib/mcp/schema.ts';
import { DEPLOY_TO_NIBRUN_SKILL_URI } from '#lib/mcp/skills.ts';
import { deploymentChatId } from '#lib/mcp/tools/shared/chat-id.ts';
import {
  appForDeployment,
  DeploymentTargetSchema,
} from '#lib/mcp/tools/shared/deployment-target.ts';
import { handleToolResult } from '#lib/mcp/tools/shared/handle-tool-result.ts';
import { registerTool } from '#lib/mcp/tools/shared/register-tool.ts';
import { CreateArtifactBodySchema } from '#routes/api/apps/[appId]/artifacts/model.ts';
import { DeploymentResponseSchema } from '#routes/api/apps/[appId]/deployments/model.ts';
import { AppResponseSchema } from '#routes/api/apps/model.ts';
import type { AppsService } from '#services/apps.service.ts';
import type { ArtifactsService } from '#services/artifacts.service.ts';
import type { DeploymentsService } from '#services/deployments.service.ts';
import type { ImageArtifactsService } from '#services/image-artifacts.service.ts';

const FetchedBinarySchema = Type.Extract(
  CreateArtifactBodySchema,
  Type.Object({ url: Type.String() }),
);
const ImageSourceSchema = Type.Extract(
  CreateArtifactBodySchema,
  Type.Object({ image: Type.Unknown() }),
).properties.image;
const ChatGptFileInputSchema = Type.Object(
  {
    download_url: {
      ...FetchedBinarySchema.properties.url,
      description:
        'Use the download link from the client’s file reference so nibrun can fetch the attached binary.',
    },
    file_id: Type.String({
      minLength: 1,
      description: 'Copy the identifier from the selected attachment’s file reference.',
    }),
    mime_type: Type.Optional(
      Type.String({
        description: 'Media type reported by the client for the attachment, when available.',
      }),
    ),
    file_name: Type.Optional(
      Type.String({
        description: 'Original filename supplied by the client for the attached binary.',
      }),
    ),
  },
  { additionalProperties: false },
);
const DEFAULT_BINARY_FILENAME = Value.Parse(FilenameSchema, 'app');
const DeployAppInputSchema = Type.Object(
  {
    ...DeploymentTargetSchema.properties,
    chatId: {
      ...McpDeploymentSchema.properties.chatId,
      description:
        'Use the current chat ID supplied by your client, if available. If omitted, nibrun can record the client session ID, which may be anonymous and may not resolve to a chat URL.',
    },
    artifactId: Type.Optional({
      ...ArtifactIdSchema,
      description: `Use upload.artifactId from ${MCP_TOOL_NAMES.prepareDeploy} after uploading the binary for that app.`,
    }),
    url: Type.Optional(FetchedBinarySchema.properties.url),
    binary: Type.Optional({
      ...ChatGptFileInputSchema,
      description: 'Use the file reference supplied by a client with native attachment support.',
    }),
    image: Type.Optional(
      Type.Object(ImageSourceSchema.properties, { additionalProperties: false }),
    ),
    sha256: FetchedBinarySchema.properties.sha256,
  },
  {
    additionalProperties: false,
    oneOf: [
      { required: ['url'] },
      { required: ['binary'] },
      { required: ['artifactId'] },
      { required: ['image'] },
    ],
    allOf: [
      ...DeploymentTargetSchema.allOf,
      { not: { required: ['name', 'artifactId'] } },
      { not: { required: ['sha256', 'artifactId'] } },
      { not: { required: ['sha256', 'image'] } },
    ],
  },
);
const inputSchema = fromTypeBox(DeployAppInputSchema);
const outputSchema = fromTypeBox(
  Type.Object({
    app: AppResponseSchema,
    deployment: DeploymentResponseSchema,
    url: Type.String({
      format: 'uri',
      description:
        'The app’s public HTTPS URL, preferring an active custom domain. A pending deployment has not been confirmed healthy.',
    }),
  }),
);

type DeployAppOutput = StandardSchemaWithJSON.InferOutput<typeof outputSchema>;

export function registerDeployAppTool({
  server,
  appsService,
  artifactsService,
  imageArtifactsService,
  deploymentsService,
  ownerId,
  clientId,
}: {
  server: McpServer;
  appsService: AppsService;
  artifactsService: ArtifactsService;
  imageArtifactsService: ImageArtifactsService;
  deploymentsService: DeploymentsService;
  ownerId: OwnerId;
  clientId: OAuthClientId;
}) {
  registerTool({
    server,
    name: MCP_TOOL_NAMES.deployApp,
    config: {
      title: 'Deploy an application',
      description: `Create or redeploy an app from a Linux x86_64 binary or a public digest-pinned OCI image. Set the image program and working directory explicitly. Redeploying replaces its current release. Include chatId if your current chat ID is available; omit it rather than guessing. For a local binary, call ${MCP_TOOL_NAMES.prepareDeploy} only when you can read the file and PUT its exact bytes with Content-Length. If you cannot make that request, use binary or url when one is available; otherwise stop and give the user the CLI or dashboard path. Do not call ${MCP_TOOL_NAMES.prepareDeploy} merely because native file binding is unavailable. Read ${DEPLOY_TO_NIBRUN_SKILL_URI} via resources/read for the workflow.`,
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: true,
        idempotentHint: false,
      },
      _meta: { 'openai/fileParams': ['binary'] },
    },
    callback: handleToolResult(async function deployApp(
      ...[input, { mcpReq }]: Parameters<ToolCallback<typeof inputSchema>>
    ): Promise<DeployAppOutput> {
      const sessionId = mcpReq._meta?.['openai/session'];
      const app = await appForDeployment({ appsService, ownerId, target: input });
      const artifact = await artifactForDeployment({
        input,
        appId: app.id,
        ownerId,
        artifactsService,
        imageArtifactsService,
      });
      const deployment = await deploymentsService.createWithMcpClient({
        appId: app.id,
        ownerId,
        clientId,
        chatId: deploymentChatId({ chatId: input.chatId, sessionId }),
        artifactId: artifact.id,
      });
      return { app, deployment, url: appUrl(app.hostnames) };
    }),
  });
}

async function artifactForDeployment({
  input,
  appId,
  ownerId,
  artifactsService,
  imageArtifactsService,
}: {
  input: typeof DeployAppInputSchema.static;
  appId: AppId;
  ownerId: OwnerId;
  artifactsService: ArtifactsService;
  imageArtifactsService: ImageArtifactsService;
}) {
  const { artifactId, url, binary, sha256, image } = input;
  if (image !== undefined) {
    return await imageArtifactsService.create({
      appId,
      ownerId,
      image,
      isAnonymous: false,
      deploymentGrant: null,
    });
  }
  if (artifactId !== undefined) {
    return (
      (await imageArtifactsService.find({ appId, ownerId, artifactId })) ??
      (await artifactsService.completeUpload({ appId, ownerId, artifactId }))
    );
  }
  return await artifactsService.createFromUrl({
    appId,
    ownerId,
    deploymentGrant: null,
    isAnonymous: false,
    url: Value.Parse(FetchedBinarySchema.properties.url, binary?.download_url ?? url),
    filename:
      binary === undefined
        ? undefined
        : Value.Check(FilenameSchema, binary.file_name)
          ? binary.file_name
          : DEFAULT_BINARY_FILENAME,
    sha256,
  });
}
