import { MEMORY_LIMIT_REACHED_CODE } from '@repo/api-constants';
import { t } from 'elysia';
import { OwnedAppStateSchema } from '#lib/api/app.ts';
import {
  VolumeStorageMigrationSchema,
  type VolumeStorageMigrationState,
} from '#lib/api/volume-storage-migration.ts';
import { AppRequestErrorSchema } from '#routes/api/apps/model.ts';

// One transition per request prevents cancellation and suspension from being partially applied.
export const AppStateConflictSchema = t.Object({
  ...AppRequestErrorSchema.properties,
  code: t.Optional(t.Literal(MEMORY_LIMIT_REACHED_CODE)),
});

export const AppStateRequestSchema = t.Union([
  t.Object({ state: OwnedAppStateSchema }, { additionalProperties: false }),
  t.Object(
    {
      volumeStorageMigration: t.Object(
        {
          configId: VolumeStorageMigrationSchema.properties.configId,
          state: t.Literal('cancelled' satisfies VolumeStorageMigrationState),
        },
        { additionalProperties: false },
      ),
    },
    { additionalProperties: false },
  ),
]);
