import { describe, expect, spyOn, test } from 'bun:test';
import { MEMORY_LIMIT_REACHED_CODE } from '@repo/api-constants';
import { StatusMap } from 'elysia';
import { MemoryLimitReachedError } from '#lib/app-quota.ts';
import { CustomBucketsDisabledError } from '#lib/custom-bucket-access.ts';
import { ConflictError } from '#lib/errors.ts';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, type Route, routesUnder, sendJson } from '#tests/controllers/support/api.ts';

const { AppsServicePlugin } = await import('#services/plugins.ts');

const APPS_URL = `${ORIGIN}/api/apps`;
const APP_URL = `${APPS_URL}/app-1`;

test('only whole in-range memory units reach the account capacity check', async () => {
  const { cookie, ownerId } = await registeredAccount();
  const call = spyOn(AppsServicePlugin.decorator.appsService, 'update').mockRejectedValue(
    new ConflictError('No capacity'),
  );
  try {
    function resize(memoryMib: number) {
      return sendJson({
        method: 'PATCH',
        url: APP_URL,
        headers: { cookie },
        body: { config: { memoryMib } },
      });
    }
    const partialUnit = 257;
    const exceedsMaximum = 32768;
    for (const invalid of [0, partialUnit, exceedsMaximum]) {
      expect((await resize(invalid)).status).toBe(StatusMap['Bad Request']);
    }
    expect(call).not.toHaveBeenCalled();
    const memoryMib = 512;
    expect((await resize(memoryMib)).status).toBe(StatusMap.Conflict);
    expect(call).toHaveBeenCalledWith(
      expect.objectContaining({ ownerId, patch: { config: { memoryMib } } }),
    );
  } finally {
    call.mockRestore();
  }
});

test('a memory allowance refusal keeps its conflict status and names the limit', async () => {
  const { cookie } = await registeredAccount();
  const refusal = new MemoryLimitReachedError();
  spyOn(AppsServicePlugin.decorator.appsService, 'update').mockRejectedValue(refusal);
  const response = await sendJson({
    method: 'PATCH',
    url: APP_URL,
    headers: { cookie },
    body: { config: { memoryMib: 512 } },
  });
  expect(response.status).toBe(StatusMap.Conflict);
  expect(await response.json()).toEqual({
    error: refusal.message,
    code: MEMORY_LIMIT_REACHED_CODE,
  });
});

// The routes this file answers for: the app collection, one app, and its state. Everything
// deeper has a suite of its own.
const OWN_ROUTE = /^\/api\/apps(\/:appId(\/state)?)?$/;

// A well-formed body for every route that takes one, so what refuses it is the missing session
// and not the shape — the schema is checked before the session is. Keyed by the route as the app
// lists it, which is what makes a route these controllers gain without a line here a failure
// rather than a route nobody asked about.
const A_BODY: Record<string, unknown> = {
  'POST /api/apps': { name: 'pocketbase' },
  'PATCH /api/apps/:appId': {},
  'PUT /api/apps/:appId/state': { state: 'suspended' },
};

const BODILESS = new Set(['GET', 'DELETE']);

function asRequest({ method, path }: Route) {
  const body = A_BODY[`${method} ${path}`];
  if (body === undefined && !BODILESS.has(method)) {
    throw new Error(`${method} ${path} takes a body this suite does not know: add one to A_BODY.`);
  }
  return { method, url: `${ORIGIN}${path.replace(':appId', 'app-1')}`, body };
}

// Well-formed on its own terms, so what refuses it is the api owning the field rather than the
// value being wrong.
const A_HEALTH_CHECK = {
  intervalMs: 1_000,
  timeoutMs: 500,
  gracePeriodMs: 10_000,
  healthyThreshold: 1,
  unhealthyThreshold: 3,
};

const A_RESTART_POLICY = {
  maxRestarts: 100,
  initialBackoffMs: 500,
  maxBackoffMs: 30_000,
  backoffFactor: 2,
  resetAfterMs: 60_000,
};

const OWNED_ROUTES = routesUnder('/api/apps').filter(({ path }) => OWN_ROUTE.test(path));

// Restated rather than derived, so a route these controllers gain or lose is noticed here.
const OWN_ROUTE_COUNT = 6;

describe('nothing under /api/apps answers a caller with no session', () => {
  test('the app lists the routes this suite expects to answer for', () => {
    expect(OWNED_ROUTES).toHaveLength(OWN_ROUTE_COUNT);
  });

  test.each(OWNED_ROUTES)('$method $path is refused', async (route) => {
    // Unauthorized rather than Not Found: every route is mounted, each one refuses to serve.
    expect((await sendJson(asRequest(route))).status).toBe(StatusMap.Unauthorized);
  });

  // A path segment is a plain string until a handler parses it, so a malformed one is refused
  // for the session it lacks rather than for its shape — which is the order a stranger should
  // meet: whether the id was well-formed is not something an unauthenticated caller learns.
  test('an appId the schema would refuse is still refused for the session first', async () => {
    const response = await sendJson({ method: 'GET', url: `${APPS_URL}/-not-an-app-id` });

    expect(response.status).toBe(StatusMap.Unauthorized);
  });
});

test.each([
  {
    method: 'POST',
    url: APPS_URL,
    operation: 'create',
    fields: { name: 'bucket-app' },
    config: { access: { kind: 'public' } },
  },
  { method: 'PATCH', url: APP_URL, operation: 'update', fields: {}, config: {} },
] as const)(
  '$method accepts bucket credentials and returns the permission refusal without their values',
  async ({ method, url, operation, fields, config }) => {
    const account = await registeredAccount();
    const volumeStorage = {
      endpoint: 'https://objects.example.com',
      bucket: 'customer-data',
      auth: {
        kind: 'session',
        accessKeyId: 'access',
        secretAccessKey: 'secret',
        sessionToken: 'token',
      },
      encryptionPassword: 'file-password',
    };
    const refusal = new CustomBucketsDisabledError();
    const call = spyOn(AppsServicePlugin.decorator.appsService, operation).mockRejectedValue(
      refusal,
    );
    try {
      const response = await sendJson({
        method,
        url,
        headers: { cookie: account.cookie },
        body: { ...fields, config: { ...config, volumeStorage } },
      });
      expect(response.status).toBe(StatusMap.Forbidden);
      expect(await response.json()).toEqual(refusal.response);
      expect(call).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: account.ownerId,
          ...(operation === 'update'
            ? { patch: { config: { volumeStorage } } }
            : { config: { ...config, volumeStorage } }),
        }),
      );
    } finally {
      call.mockRestore();
    }
  },
);

// Elysia raises its own 422 for a schema violation; `elysiaErrorHandler` rewrites it, and a
// client reading the status would otherwise see two different codes for one kind of mistake.
describe('a malformed request is a bad request', () => {
  test.each([
    { method: 'POST', url: APPS_URL, fields: { name: 'test-app' } },
    { method: 'PATCH', url: APP_URL, fields: {} },
  ] as const)(
    'app owners cannot supply a bucket prefix with $method',
    async ({ method, url, fields }) => {
      const response = await sendJson({
        method,
        url,
        body: {
          ...fields,
          config: {
            access: { kind: 'public' },
            volumeStorage: {
              endpoint: 'https://objects.example.test',
              bucket: 'customer-data',
              prefix: 'another-app',
              auth: { kind: 'anonymous' },
              encryptionPassword: 'test-password',
            },
          },
        },
      });
      expect(response.status).toBe(StatusMap['Bad Request']);
      expect(await response.text()).not.toContain('test-password');
    },
  );

  test('creating an app without naming it', async () => {
    const response = await sendJson({ method: 'POST', url: APPS_URL, body: { config: {} } });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  test('patching an app with a port that is not one', async () => {
    const response = await sendJson({
      method: 'PATCH',
      url: APP_URL,
      body: { config: { access: { kind: 'public' }, httpPort: 0 } },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  // Every field is optional, so a misspelled one matches nothing and would otherwise be a 200
  // for an edit that never happened.
  test('patching an app with a field it does not have', async () => {
    const response = await sendJson({ method: 'PATCH', url: APP_URL, body: { httpport: 8080 } });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  // TypeBox treats a key the pattern does not match as no part of the record at all, so without
  // the schema being closed this is a 200 for a variable that was never stored.
  test('patching an environment variable a shell would not accept either', async () => {
    const response = await sendJson({
      method: 'PATCH',
      url: APP_URL,
      body: { config: { access: { kind: 'public' }, environment: { 'NOT-A-NAME': 'x' } } },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  // The guest is what substitutes a value naming a runtime one, and a name it does not offer
  // fails the boot rather than reaching the binary — so the api is where a typo is still an
  // answer to whoever made it.
  test('patching a variable that names a runtime value the guest does not offer', async () => {
    const response = await sendJson({
      method: 'PATCH',
      url: APP_URL,
      body: {
        // biome-ignore lint/suspicious/noTemplateCurlyInString: the syntax being validated, not an interpolation
        config: { access: { kind: 'public' }, environment: { URL: 'https://${NIBRUN_SLUG}/x' } },
      },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  // Elysia serialises the whole request body into its validation message, and a body now carries
  // an app's environment. A mistyped port must not answer with the secrets sent beside it.
  test('a refused request does not carry back what was sent with it', async () => {
    const response = await sendJson({
      method: 'PATCH',
      url: APP_URL,
      body: {
        config: {
          access: { kind: 'public' },
          environment: { TOKEN: 'sk-must-not-come-back' },
          httpPort: 0,
        },
      },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
    expect(await response.text()).not.toContain('sk-must-not-come-back');
  });

  // Readable on the way out, refused on the way in: the api sizes the filesystem, so a caller
  // that thinks it can choose has to be told rather than quietly ignored.
  // `deleting` and `deleted` are states an app is put in by being deleted and by a host saying
  // its filesystem is gone. Accepting either here would be a deletion asked for by the wrong
  // route, or an app calling itself gone while its bytes are still on a disk somewhere.
  test.each(['deleting', 'deleted', 'paused'])('asking for the %s state', async (state) => {
    const response = await sendJson({
      method: 'PUT',
      url: `${APP_URL}/state`,
      body: { state },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  test('renaming an app to nothing', async () => {
    const response = await sendJson({ method: 'PATCH', url: APP_URL, body: { name: '' } });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  test('patching the volume size is refused, because the api owns it', async () => {
    const response = await sendJson({
      method: 'PATCH',
      url: APP_URL,
      body: { config: { access: { kind: 'public' }, volumeSizeBytes: 1024 } },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  // The rest of the machine is the api's to size for the same reason the filesystem is, and a
  // request asking for a bigger one has to be told so rather than answered 200 by a schema that
  // dropped the field.
  test('patching the machine resources is refused, because the api owns them', async () => {
    const response = await sendJson({
      method: 'PATCH',
      url: APP_URL,
      body: {
        config: { access: { kind: 'public' }, resources: { vcpuCount: 4, memoryMib: 4096 } },
      },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  // A TCP connect to `PORT` is the whole probe, and how often it runs and how many failures
  // condemn an instance are nibrun's to decide — an app that could set its own thresholds could
  // also make itself unkillable.
  test('patching the health check is refused, because the api owns it', async () => {
    const response = await sendJson({
      method: 'PATCH',
      url: APP_URL,
      body: {
        config: {
          access: { kind: 'public' },
          healthCheck: { ...A_HEALTH_CHECK, path: '/healthz' },
        },
      },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  // A tenant that set its own budget could ask to be restarted forever, and an app that crashes
  // on every boot would then be a host's problem rather than its owner's.
  test('patching the restart policy is refused, because the api owns it', async () => {
    const response = await sendJson({
      method: 'PATCH',
      url: APP_URL,
      body: { config: { access: { kind: 'public' }, restartPolicy: A_RESTART_POLICY } },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  test('creating an app that asks for its own machine resources', async () => {
    const response = await sendJson({
      method: 'POST',
      url: APPS_URL,
      body: { name: 'pocketbase', config: { resources: { vcpuCount: 4, memoryMib: 4096 } } },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  test('creating an app that asks for its own health check', async () => {
    const response = await sendJson({
      method: 'POST',
      url: APPS_URL,
      body: { name: 'pocketbase', config: { healthCheck: A_HEALTH_CHECK } },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  test('creating an app that asks for its own restart policy', async () => {
    const response = await sendJson({
      method: 'POST',
      url: APPS_URL,
      body: { name: 'pocketbase', config: { restartPolicy: A_RESTART_POLICY } },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  test('creating an app with a field it does not have', async () => {
    const response = await sendJson({
      method: 'POST',
      url: APPS_URL,
      body: { name: 'pocketbase', regionn: 'eu' },
    });

    expect(response.status).toBe(StatusMap['Bad Request']);
  });
});

test.each([true, false])(
  'owners cannot set extra ports to %s through app writes',
  async (hasExtraPublicPort) => {
    for (const request of [
      {
        method: 'POST' as const,
        url: APPS_URL,
        body: { name: 'pocketbase', config: { hasExtraPublicPort } },
      },
      { method: 'PATCH' as const, url: APP_URL, body: { hasExtraPublicPort } },
    ]) {
      expect((await sendJson(request)).status).toBe(StatusMap['Bad Request']);
    }
  },
);
