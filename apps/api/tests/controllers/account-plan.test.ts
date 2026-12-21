import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { StatusMap } from 'elysia';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, send } from '#tests/controllers/support/api.ts';

const { auth, AccountPlanServicePlugin } = await import('#services/plugins.ts');
const url = `${ORIGIN}/api/account/plan`;

afterEach(function restoreMocks() {
  mock.restore();
});

test('the account plan is private to registered accounts', async () => {
  const get = spyOn(AccountPlanServicePlugin.decorator.accountPlanService, 'get');
  expect((await send({ url })).status).toBe(StatusMap.Unauthorized);
  const anonymous = await auth.api.signInAnonymous({ returnHeaders: true });
  const headers = { authorization: `Bearer ${anonymous.response.token}` };
  expect((await send({ url, headers })).status).toBe(StatusMap.Forbidden);
  expect(get).not.toHaveBeenCalled();
});

test('the session selects the owner and unlimited apps serialize as null', async () => {
  const account = await registeredAccount();
  const get = spyOn(AccountPlanServicePlugin.decorator.accountPlanService, 'get').mockResolvedValue(
    {
      planId: 'hobby',
      appLimit: null,
      awakeLimit: 5,
      includedAlwaysOn: 1,
      customDomains: true,
      customBuckets: false,
      appGrants: [],
    },
  );
  const response = await send({
    url: `${url}?ownerId=another-owner`,
    headers: { cookie: account.cookie },
  });
  expect(response.status).toBe(StatusMap.OK);
  expect(get).toHaveBeenCalledWith({ ownerId: account.ownerId });
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(await response.json()).toMatchObject({ planId: 'hobby', appLimit: null });
});
