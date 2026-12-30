import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { StatusMap } from 'elysia';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, send } from '#tests/controllers/support/api.ts';

const { auth, AccountServicePlugin } = await import('#services/plugins.ts');
const url = `${ORIGIN}/api/account`;

afterEach(function restoreMocks() {
  mock.restore();
});

test('the account overview is private to registered accounts', async () => {
  const get = spyOn(AccountServicePlugin.decorator.accountService, 'get');
  expect((await send({ url })).status).toBe(StatusMap.Unauthorized);
  const anonymous = await auth.api.signInAnonymous({ returnHeaders: true });
  const headers = { authorization: `Bearer ${anonymous.response.token}` };
  expect((await send({ url, headers })).status).toBe(StatusMap.Forbidden);
  expect(get).not.toHaveBeenCalled();
});

test('billing only exposes the signed-in owner’s subscription and recurring subtotal', async () => {
  const { cookie, ownerId } = await registeredAccount();
  const resource = `${ORIGIN}/api/billing?ownerId=another`;
  const current = {
    planId: 'hobby',
    addOns: { alwaysOn: 1, memoryMib: 256 },
    baseMonthlyUsd: 5,
    addOnsMonthlyUsd: 2,
    monthlyUsd: 7,
    recoveryStatus: null,
    subscription: {
      status: 'active',
      currentPeriodEnd: '2099-01-01T00:00:00Z',
      cancelAtPeriodEnd: false,
    },
    limits: { apps: null, awake: 6, alwaysOn: 2, customDomains: 2, extraMemoryMib: 256 },
  } as const;
  const get = spyOn(AccountServicePlugin.decorator.accountService, 'billing').mockResolvedValue(
    current,
  );
  expect((await send({ url: resource })).status).toBe(StatusMap.Unauthorized);
  const response = await send({ url: resource, headers: { cookie } });
  expect(response.status).toBe(StatusMap.OK);
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(get).toHaveBeenCalledWith(ownerId);
  expect(await response.json()).toEqual(current);
});

test('the session selects the owner and unlimited apps serialize as null', async () => {
  const account = await registeredAccount();
  const get = spyOn(AccountServicePlugin.decorator.accountService, 'get').mockResolvedValue({
    capacity: {
      purchased: { alwaysOn: 0, memoryMib: 0 },
      complimentary: { alwaysOn: 0, memoryMib: 0 },
      allocated: { alwaysOn: 0, memoryMib: 0 },
      available: { alwaysOn: 1, memoryMib: 0 },
    },
    billing: {
      planId: 'hobby',
      subscription: {
        status: 'trialing',
        currentPeriodEnd: '2027-01-22T00:00:00.000Z',
        cancelAtPeriodEnd: false,
      },
    },
    limits: { apps: null, awake: 5, alwaysOn: 1, customDomains: 2, extraMemoryMib: 0 },
    features: { customDomains: true, customBuckets: false },
    allocations: [],
  });
  const response = await send({
    url: `${url}?ownerId=another-owner`,
    headers: { cookie: account.cookie },
  });
  expect(response.status).toBe(StatusMap.OK);
  expect(get).toHaveBeenCalledWith({ ownerId: account.ownerId });
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(await response.json()).toMatchObject({
    billing: { planId: 'hobby', subscription: { status: 'trialing' } },
    limits: { apps: null },
    capacity: { available: { alwaysOn: 1, memoryMib: 0 } },
  });
});
