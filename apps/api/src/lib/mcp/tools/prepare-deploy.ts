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
import { UPLOAD_URL_TTL_SECONDS } from '#repositories/artifact-storage.repository.ts';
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
        'The newly created or existing application. Pass next.appId when deploying the uploaded binary.',
    },
    upload: Type.Object(
      {
        ...StagedUploadSchema.properties,
        method: Type.Literal('PUT', {
          description: 'HTTP method for the signed upload. Send no nibrun authorization header.',
        }),
        contentLength: Type.Integer({
          minimum: 0,
          description:
            'Required Content-Length, in bytes. The signed URL rejects any other request length.',
        }),
        expiresInSeconds: Type.Literal(UPLOAD_URL_TTL_SECONDS, {
          description:
            'Seconds before the signed URL stops accepting the request. Upload immediately; request a fresh URL with the existing appId if it expires.',
        }),
      },
      {
        additionalProperties: false,
        description:
          'Signed direct-upload request. A successful response does not deploy the binary.',
      },
    ),
    next: Type.Object(
      {
        tool: Type.Literal(MCP_TOOL_NAMES.deployApp, {
          description: 'Call this tool only after the PUT returns 2xx.',
        }),
        appId: {
          ...AppResponseSchema.properties.id,
          description: 'Pass this as appId to the follow-up deployment tool.',
        },
        artifactId: {
          ...StagedUploadSchema.properties.artifactId,
          description: 'Pass this as artifactId to the follow-up deployment tool.',
        },
      },
      {
        additionalProperties: false,
        description: 'Arguments that finalize and deploy this upload.',
      },
    ),
  }),
);

type PrepareDeployInput = StandardSchemaWithJSON.InferOutput<typeof inputSchema>;
type PrepareDeployOutput = StandardSchemaWithJSON.InferOutput<typeof outputSchema>;

export function registerPrepareDeployTool({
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
    name: MCP_TOOL_NAMES.prepareDeploy,
    config: {
      title: 'Prepare nibrun deployment',
      description: `Stage a direct HTTP upload only when you can immediately read the binary and PUT it with an exact Content-Length. A code sandbox without outbound HTTP cannot complete this path; do not call this tool in that case. Creating the app does not deploy it. The signed URL expires after upload.expiresInSeconds. PUT the raw binary to upload.url using upload.method and upload.contentLength, wait for 2xx, then call ${MCP_TOOL_NAMES.deployApp} with next.appId and next.artifactId. If environment setup delays the upload, call this tool again with the existing appId for a fresh URL. Read ${DEPLOY_TO_NIBRUN_SKILL_URI} via resources/read for the workflow.`,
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
      return {
        app,
        upload: {
          ...upload,
          method: 'PUT',
          contentLength: input.sizeBytes,
          expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
        },
        next: {
          tool: MCP_TOOL_NAMES.deployApp,
          appId: app.id,
          artifactId: upload.artifactId,
        },
      };
    }),
  });
}
