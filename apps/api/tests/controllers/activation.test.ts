import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { StatusMap } from 'elysia';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, sendJson } from '#tests/controllers/support/api.ts';

const { auth, ActivationServicePlugin } = await import('#services/plugins.ts');
const request = {
  method: 'PUT',
  url: `${ORIGIN}/api/apps/first/activation`,
  body: { activation: 'always' },
};

afterEach(() => {
  mock.restore();
});

test('only registered owners can request an activation, and the session selects the owner', async () => {
  const set = spyOn(ActivationServicePlugin.decorator.activationService, 'set').mockResolvedValue({
    activation: 'always',
  });
  expect((await sendJson(request)).status).toBe(StatusMap.Unauthorized);
  const guest = await auth.api.signInAnonymous({ returnHeaders: true });
  const authorization = `Bearer ${guest.response.token}`;
  expect((await sendJson({ ...request, headers: { authorization } })).status).toBe(
    StatusMap.Forbidden,
  );
  const { cookie, ownerId } = await registeredAccount();
  const headers = { cookie };
  for (const body of [{ activation: 'sometimes' }, { ...request.body, ownerId: 'other' }]) {
    expect((await sendJson({ ...request, headers, body })).status).toBe(StatusMap['Bad Request']);
  }
  expect(set).not.toHaveBeenCalled();
  const response = await sendJson({ ...request, headers });
  expect(response.status).toBe(StatusMap.OK);
  expect(await response.json()).toEqual(request.body);
  expect(set).toHaveBeenCalledWith(
    expect.objectContaining({ ownerId, appId: 'first', activation: 'always' }),
  );
});
