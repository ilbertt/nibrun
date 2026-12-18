import { text } from '@clack/prompts';
import type { InferOptions } from '@parshjs/core';
import type { PaidRequest, PaidRequestType } from '@repo/api-client/models';
import type { PublicApiClient } from '@repo/api-client/public';
import { unwrap } from '@repo/api-client/unwrap';
import { MAX_PAID_APPS_REQUEST, MIN_PAID_APPS_REQUEST } from '@repo/api-constants';
import { currentPaidResourceAmounts } from '@repo/app-operations';
import { z } from 'zod';
import type { command } from '#commands/paid-request.ts';
import { PROGRAM_NAME, SHARED_OPTIONS } from '#config.ts';
import { selectApp } from '#lib/apps.ts';
import { UsageError } from '#lib/errors.ts';
import { defineOutput } from '#lib/output.ts';
import {
  completePaidPortAmount,
  REQUESTED_PORTS_AMOUNT_FLAG,
  REQUESTED_PORTS_AMOUNT_SCHEMA,
} from '#lib/paid-port-requests.ts';
import {
  completePaidResourceAmounts,
  PAID_RESOURCE_AMOUNTS_SCHEMA,
  PAID_RESOURCE_OPTIONS_SCHEMA,
} from '#lib/paid-resource-requests.ts';
import { answered } from '#lib/prompts.ts';

const REQUEST_TYPES = [
  'apps',
  'custom-bucket',
  'custom-domain',
  'always-on',
  'resources',
  'extra-public-port',
] as const satisfies readonly PaidRequestType[];
type CliPaidRequestType = (typeof REQUEST_TYPES)[number];

export const PAID_REQUEST_TYPE_SCHEMA = z.enum(REQUEST_TYPES, {
  error: `Supported paid request types: ${REQUEST_TYPES.join(', ')}.`,
});

export const APP_PAID_REQUEST_TYPE_SCHEMA = PAID_REQUEST_TYPE_SCHEMA.exclude(['apps']);
const AppFeatureRequestTypeSchema = APP_PAID_REQUEST_TYPE_SCHEMA.exclude([
  'resources',
  'extra-public-port',
]);

export const REQUESTED_APPS_AMOUNT_FLAG = 'requested-apps-amount';

export const REQUESTED_APPS_AMOUNT_SCHEMA = z
  .number()
  .int()
  .min(MIN_PAID_APPS_REQUEST)
  .max(MAX_PAID_APPS_REQUEST);

const PaidRequestOptionsSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal(PAID_REQUEST_TYPE_SCHEMA.enum.apps),
    [REQUESTED_APPS_AMOUNT_FLAG]: REQUESTED_APPS_AMOUNT_SCHEMA.optional(),
  }),
  z.strictObject({
    type: AppFeatureRequestTypeSchema,
    [SHARED_OPTIONS.app.name]: SHARED_OPTIONS.app.option.schema,
  }),
  z.strictObject({
    type: z.literal(PAID_REQUEST_TYPE_SCHEMA.enum['extra-public-port']),
    [SHARED_OPTIONS.app.name]: SHARED_OPTIONS.app.option.schema,
    [REQUESTED_PORTS_AMOUNT_FLAG]: REQUESTED_PORTS_AMOUNT_SCHEMA.optional(),
  }),
  z.strictObject({
    type: z.literal(PAID_REQUEST_TYPE_SCHEMA.enum.resources),
    [SHARED_OPTIONS.app.name]: SHARED_OPTIONS.app.option.schema,
    ...PAID_RESOURCE_OPTIONS_SCHEMA.shape,
  }),
]);

export const PAID_REQUEST_HINT = `Run \`${PROGRAM_NAME} paid-request --type ${PAID_REQUEST_TYPE_SCHEMA.enum.apps}\` to tell us, or pass \`--${REQUESTED_APPS_AMOUNT_FLAG} <total>\` in scripts.`;

export const PAID_REQUEST_OUTPUT = defineOutput({
  schema: z.discriminatedUnion('requestType', [
    z.object({
      requestType: z.literal(PAID_REQUEST_TYPE_SCHEMA.enum.apps),
      requestedAppsAmount: REQUESTED_APPS_AMOUNT_SCHEMA,
    }),
    z.object({
      requestType: AppFeatureRequestTypeSchema,
      appId: z.string(),
    }),
    z.object({
      requestType: z.literal(PAID_REQUEST_TYPE_SCHEMA.enum['extra-public-port']),
      appId: z.string(),
      requestedPortsAmount: REQUESTED_PORTS_AMOUNT_SCHEMA,
    }),
    PAID_RESOURCE_AMOUNTS_SCHEMA.safeExtend({
      requestType: z.literal(PAID_REQUEST_TYPE_SCHEMA.enum.resources),
      appId: z.string(),
    }),
  ]),
  render: function renderRequest({ value, out }) {
    if (value.requestType === PAID_REQUEST_TYPE_SCHEMA.enum.apps) {
      const { requestedAppsAmount } = value;
      out.success(
        `Thanks! We recorded your request for ${requestedAppsAmount} app${requestedAppsAmount === 1 ? '' : 's'} in total. Paid apps are coming.`,
      );
      return;
    }
    if (value.requestType === PAID_REQUEST_TYPE_SCHEMA.enum.resources) {
      out.success(
        `Thanks! We recorded your request for ${value.requestedVcpuCount} vCPUs, ${value.requestedMemoryMib} MiB RAM, and ${value.requestedVolumeGib} GiB volume in total for app ${value.appId}. This does not resize the app or charge you.`,
      );
      return;
    }
    if (value.requestType === PAID_REQUEST_TYPE_SCHEMA.enum['extra-public-port']) {
      out.success(
        `Thanks! We recorded your request for ${value.requestedPortsAmount} extra public port${value.requestedPortsAmount === 1 ? '' : 's'} for app ${value.appId}. This does not enable the ports or charge you.`,
      );
      return;
    }
    const requestedFeatures = {
      'always-on': `keep app ${value.appId} always on`,
      'custom-bucket': `use your own S3-compatible bucket for app ${value.appId}`,
      'custom-domain': `add custom domains to app ${value.appId}`,
    } satisfies Record<z.infer<typeof AppFeatureRequestTypeSchema>, string>;
    out.success(
      `Thanks! We recorded your request to ${requestedFeatures[value.requestType]}. This does not enable the feature or charge you.`,
    );
  },
});

export async function completePaidRequest({
  options,
  interactive,
  api,
}: {
  options: InferOptions<typeof command.options>;
  interactive: boolean;
  api: PublicApiClient;
}): Promise<Extract<PaidRequest, { requestType: CliPaidRequestType }>> {
  const supplied = Object.fromEntries(
    Object.entries(options).filter(function provided([, value]) {
      return value !== undefined;
    }),
  );
  const parsed = PaidRequestOptionsSchema.safeParse(supplied);
  if (!parsed.success) {
    const reason = parsed.error.issues
      .map(function describeIssue(issue) {
        return issue.message;
      })
      .join('; ');
    throw new UsageError(`Invalid options for --type ${options.type}: ${reason}`);
  }
  if (parsed.data.type === PAID_REQUEST_TYPE_SCHEMA.enum.apps) {
    return {
      requestType: parsed.data.type,
      requestedAppsAmount:
        parsed.data[REQUESTED_APPS_AMOUNT_FLAG] ?? (await requestedAppsAmount(interactive)),
    };
  }
  const app = await selectApp({
    api,
    name: parsed.data[SHARED_OPTIONS.app.name],
    interactive,
  });
  if (parsed.data.type === PAID_REQUEST_TYPE_SCHEMA.enum['extra-public-port']) {
    return {
      requestType: parsed.data.type,
      appId: app.id,
      requestedPortsAmount: await completePaidPortAmount({
        amount: parsed.data[REQUESTED_PORTS_AMOUNT_FLAG],
        interactive,
      }),
    };
  }
  if (parsed.data.type === PAID_REQUEST_TYPE_SCHEMA.enum.resources) {
    const selected = unwrap(await api.api.apps({ appId: app.id }).get());
    return {
      requestType: parsed.data.type,
      appId: app.id,
      ...(await completePaidResourceAmounts({
        options: parsed.data,
        interactive,
        current: currentPaidResourceAmounts(selected.config),
      })),
    };
  }
  return { requestType: parsed.data.type, appId: app.id };
}

async function requestedAppsAmount(interactive: boolean): Promise<number> {
  if (!interactive) {
    throw new UsageError(
      `Pass --${REQUESTED_APPS_AMOUNT_FLAG} with the total you need: ${PROGRAM_NAME} paid-request --type ${PAID_REQUEST_TYPE_SCHEMA.enum.apps} --${REQUESTED_APPS_AMOUNT_FLAG} <${MIN_PAID_APPS_REQUEST}-${MAX_PAID_APPS_REQUEST}>.`,
    );
  }
  const value = answered(
    await text({ message: 'How many apps do you need in total?', validate: validateAmount }),
  );
  return REQUESTED_APPS_AMOUNT_SCHEMA.parse(Number(value));
}

function validateAmount(value: string | undefined): string | undefined {
  return REQUESTED_APPS_AMOUNT_SCHEMA.safeParse(Number(value)).success
    ? undefined
    : `Enter a whole number from ${MIN_PAID_APPS_REQUEST} to ${MAX_PAID_APPS_REQUEST}.`;
}
