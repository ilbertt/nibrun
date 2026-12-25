import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { ALWAYS_ON_LIMIT_REACHED_CODE } from '@repo/api-constants';
import { StatusMap } from 'elysia';
import { AlwaysOnLimitReachedError } from '#lib/app-quota.ts';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, routesUnder, sendJson } from '#tests/controllers/support/api.ts';
import { appResource } from '#tests/controllers/support/app-resource.ts';

const { auth, AppsServicePlugin } = await import('#services/plugins.ts');
const request = {
  method: 'PATCH',
  url: `${ORIGIN}/api/apps/app-1`,
  body: { activation: 'always' },
};

afterEach(() => {
  mock.restore();
});

test('a full account returns a distinguishable PATCH conflict', async () => {
  const { cookie } = await registeredAccount();
  spyOn(AppsServicePlugin.decorator.appsService, 'update').mockRejectedValue(
    new AlwaysOnLimitReachedError(),
  );
  const response = await sendJson({ ...request, headers: { cookie } });
  expect(response.status).toBe(StatusMap.Conflict);
  expect(await response.json()).toMatchObject({ code: ALWAYS_ON_LIMIT_REACHED_CODE });
});

test('only registered owners can request an activation, and the session selects the owner', async () => {
  const update = spyOn(AppsServicePlugin.decorator.appsService, 'update');
  expect((await sendJson(request)).status).toBe(StatusMap.Unauthorized);
  const guest = await auth.api.signInAnonymous({ returnHeaders: true });
  const authorization = `Bearer ${guest.response.token}`;
  expect((await sendJson({ ...request, headers: { authorization } })).status).toBe(
    StatusMap.Forbidden,
  );
  const { cookie, ownerId } = await registeredAccount();
  const headers = { cookie };
  for (const body of [
    { activation: 'sometimes' },
    { ...request.body, ownerId: 'other' },
    { config: request.body },
  ]) {
    expect((await sendJson({ ...request, headers, body })).status).toBe(StatusMap['Bad Request']);
  }
  expect(update).not.toHaveBeenCalled();
  const app = appResource(ownerId);
  app.activation = 'always';
  update.mockResolvedValue(app);
  const response = await sendJson({ ...request, headers });
  expect(response.status).toBe(StatusMap.OK);
  expect(await response.json()).toEqual(app);
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ ownerId, appId: app.id, patch: request.body }),
  );
  expect(routesUnder('/api/apps/:appId/activation')).toEqual([]);
});
