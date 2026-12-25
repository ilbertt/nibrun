import { Value } from '@sinclair/typebox/value';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { configWithDefaults } from '#lib/app-config.ts';
import { AppResponseSchema } from '#routes/api/apps/model.ts';

export function appResource(ownerId: OwnerId) {
  const timestamp = '2026-10-27T08:00:00Z';
  return Value.Parse(AppResponseSchema, {
    id: 'app-1',
    ownerId,
    name: 'test-app',
    slug: 'test-app',
    state: 'active',
    activation: 'on-request',
    customDomainLimit: 0,
    idleTimeoutMs: 60_000,
    createdAt: timestamp,
    updatedAt: timestamp,
    config: { ...configWithDefaults(), access: { kind: 'public' }, environment: {} },
    hostnames: [
      {
        hostname: 'test-app.apps.test',
        kind: 'platform',
        state: 'active',
        dcvTarget: null,
        edgeErrors: [],
        createdAt: timestamp,
      },
    ],
    volumeStorage: null,
    volumeUsage: null,
    computeUsage: null,
    expiresAt: null,
    volumeStorageMigration: {
      configId: 'restored',
      state: 'cancelled',
      message: null,
      canCancel: false,
    },
  });
}
