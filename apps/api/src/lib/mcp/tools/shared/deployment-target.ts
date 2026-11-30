import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { ExistingAppIdSchema } from '#lib/mcp/tools/shared/app-id.ts';
import { OperationClient } from '#lib/operation-client.ts';
import { CreateAppRequestSchema } from '#routes/api/apps/model.ts';
import type { AppsService } from '#services/apps.service.ts';

export const DeploymentTargetSchema = Type.Object(
  {
    appId: Type.Optional(ExistingAppIdSchema),
    name: Type.Optional(CreateAppRequestSchema.properties.name),
    config: Type.Omit(CreateAppRequestSchema.properties.config, ['environment', 'volumeStorage'], {
      additionalProperties: false,
      description: 'Initial runtime options. Set environment variables directly in the dashboard.',
    }),
  },
  {
    additionalProperties: false,
    allOf: [
      { oneOf: [{ required: ['appId'] }, { required: ['name'] }] },
      { not: { required: ['appId', 'config'] } },
    ],
  },
);

export function appForDeployment({
  appsService,
  ownerId,
  target: { appId, name, config },
}: {
  appsService: AppsService;
  ownerId: OwnerId;
  target: typeof DeploymentTargetSchema.static;
}): ReturnType<AppsService['get']> {
  return appId === undefined
    ? appsService.create({
        client: OperationClient.Mcp,
        ownerId,
        isAnonymous: false,
        name: Value.Parse(CreateAppRequestSchema.properties.name, name),
        config,
      })
    : appsService.get({ appId, ownerId });
}
