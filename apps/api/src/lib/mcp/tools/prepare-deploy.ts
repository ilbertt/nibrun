import type { McpServer, StandardSchemaWithJSON } from '@modelcontextprotocol/server';
import { MCP_TOOL_NAMES } from '@repo/api-constants';
import { Type } from '@sinclair/typebox';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { fromTypeBox } from '#lib/mcp/schema.ts';
import { DEPLOY_TO_NIBRUN_SKILL_URI } from '#lib/mcp/skills.ts';
import {
  appForDeployment,
  DeploymentTargetSchema,
} from '#lib/mcp/tools/shared/deployment-target.ts';
import { handleToolResult } from '#lib/mcp/tools/shared/handle-tool-result.ts';
import { registerTool } from '#lib/mcp/tools/shared/register-tool.ts';
import {
  CreateArtifactBodySchema,
  CreateArtifactResponseSchema,
} from '#routes/api/apps/[appId]/artifacts/model.ts';
import { AppResponseSchema } from '#routes/api/apps/model.ts';
import type { AppsService } from '#services/apps.service.ts';
import type { ArtifactsService } from '#services/artifacts.service.ts';

const UploadedBinarySchema = Type.Extract(
  CreateArtifactBodySchema,
  Type.Object({ filename: Type.String() }),
);
const StagedUploadSchema = Type.Extract(
  CreateArtifactResponseSchema,
  Type.Object({ artifactId: Type.String() }),
);
const inputSchema = fromTypeBox(
  Type.Object(
    { ...DeploymentTargetSchema.properties, ...UploadedBinarySchema.properties },
    { additionalProperties: false, allOf: DeploymentTargetSchema.allOf },
  ),
);
const outputSchema = fromTypeBox(
  Type.Object({
    app: {
      ...AppResponseSchema,
      description:
        'The newly created or existing application. Pass app.id as appId when deploying the uploaded binary.',
    },
    upload: {
      ...StagedUploadSchema,
      description:
        'Upload instructions for this binary. After the PUT to upload.url succeeds, pass upload.artifactId as artifactId in the deployment request.',
    },
  }),
);

type PrepareDeployInput = StandardSchemaWithJSON.InferOutput<typeof inputSchema>;
type PrepareDeployOutput = StandardSchemaWithJSON.InferOutput<typeof outputSchema>;

export const prepareDeployTool = {
  name: MCP_TOOL_NAMES.prepareDeploy,
  config: {
    title: 'Prepare nibrun deployment',
    description: `Stage a binary upload for a new or existing app without starting a deployment. Requires file access and HTTP upload capability. Returns app (the target application) and upload (a staged artifact and its signed upload URL). PUT the binary bytes to upload.url, then pass app.id as appId and upload.artifactId as artifactId to ${MCP_TOOL_NAMES.deployApp} to start the release. Read ${DEPLOY_TO_NIBRUN_SKILL_URI} via resources/read for upload steps.`,
  },
  register: registerPrepareDeployTool,
};

function registerPrepareDeployTool({
  server,
  appsService,
  artifactsService,
  ownerId,
}: {
  server: McpServer;
  appsService: AppsService;
  artifactsService: ArtifactsService;
  ownerId: OwnerId;
}) {
  registerTool({
    server,
    name: prepareDeployTool.name,
    config: {
      ...prepareDeployTool.config,
      inputSchema,
      outputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: false,
      },
    },
    callback: handleToolResult(async function prepareDeploy(
      input: PrepareDeployInput,
    ): Promise<PrepareDeployOutput> {
      const app = await appForDeployment({ appsService, ownerId, target: input });
      const upload = await artifactsService.create({
        appId: app.id,
        ownerId,
        deploymentGrant: null,
        isAnonymous: false,
        filename: input.filename,
        sizeBytes: input.sizeBytes,
      });
      return { app, upload };
    }),
  });
}
