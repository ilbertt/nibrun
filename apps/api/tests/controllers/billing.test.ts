import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { StatusMap } from 'elysia';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, sendJson } from '#tests/controllers/support/api.ts';
import { TEST_API_ORIGIN } from '#tests/support/api-origin.ts';

const { auth, BillingServicePlugin } = await import('#services/plugins.ts');
const service = BillingServicePlugin.decorator.billingService;
const checkout = {
  url: `${ORIGIN}/api/billing/checkout`,
  method: 'POST',
  body: { planId: 'hobby' },
};

afterEach(() => {
  mock.restore();
});

test('only the registered owner can confirm a priced add-on replacement', async () => {
  const { cookie, ownerId } = await registeredAccount();
  const replace = spyOn(
    BillingServicePlugin.decorator.addOnsService,
    'replace',
  ).mockResolvedValue();
  const body = {
    planId: 'hobby',
    expected: { alwaysOn: 0, memoryMib: 0 },
    addOns: { alwaysOn: 1, memoryMib: 256 },
    monthlyUsd: 7,
  };
  const input = { method: 'PUT', url: `${ORIGIN}/api/billing/add-ons`, body };
  const headers = { cookie, origin: TEST_API_ORIGIN };
  expect((await sendJson(input)).status).toBe(StatusMap.Unauthorized);
  expect((await sendJson({ ...input, headers: { cookie } })).status).toBe(StatusMap.Forbidden);
  expect((await sendJson({ ...input, headers, body: { ...body, ownerId: 'other' } })).status).toBe(
    StatusMap['Bad Request'],
  );
  expect(replace).not.toHaveBeenCalled();
  expect((await sendJson({ ...input, headers })).status).toBe(StatusMap['No Content']);
  expect(replace).toHaveBeenCalledWith({ ownerId, change: body });
});

test('a registered owner can price a selection without creating a checkout', async () => {
  const { cookie } = await registeredAccount();
  const input = {
    url: `${ORIGIN}/api/billing/preview`,
    method: 'POST',
    headers: { cookie, origin: TEST_API_ORIGIN },
  };
  const addOns = { alwaysOn: 1, memoryMib: 512 };
  for (const { planId, baseMonthlyUsd, monthlyUsd } of [
    { planId: 'free', baseMonthlyUsd: 0, monthlyUsd: 3 },
    { planId: 'hobby', baseMonthlyUsd: 5, monthlyUsd: 8 },
    { planId: 'pro', baseMonthlyUsd: 15, monthlyUsd: 18 },
  ]) {
    const body = { planId, addOns };
    const response = await sendJson({ ...input, body });
    expect(await response.json()).toEqual({
      ...body,
      baseMonthlyUsd,
      addOnsMonthlyUsd: 3,
      monthlyUsd,
    });
  }
});

test('previews reject partial RAM blocks, invalid counts and client-supplied prices', async () => {
  const { cookie } = await registeredAccount();
  const input = { url: `${ORIGIN}/api/billing/preview`, method: 'POST' };
  const selection = { planId: 'hobby', addOns: { alwaysOn: 0, memoryMib: 0 } };
  expect((await sendJson({ ...input, body: selection })).status).toBe(StatusMap.Unauthorized);
  for (const body of [
    { ...selection, addOns: { alwaysOn: 0, memoryMib: 128 } },
    { ...selection, addOns: { alwaysOn: -1, memoryMib: 0 } },
    { ...selection, addOns: { alwaysOn: 1.5, memoryMib: 0 } },
    { ...selection, monthlyUsd: 0 },
  ]) {
    expect(
      (await sendJson({ ...input, headers: { cookie, origin: TEST_API_ORIGIN }, body })).status,
    ).toBe(StatusMap['Bad Request']);
  }
});

test('a portal link cannot be issued anonymously or for a different account', async () => {
  const create = spyOn(service, 'portal').mockResolvedValue({ url: 'https://example.test/portal' });
  const input = {
    method: 'POST',
    url: `${ORIGIN}/api/billing/portal?ownerId=another`,
    body: { external_customer_id: 'another' },
  };
  expect((await sendJson(input)).status).toBe(StatusMap.Unauthorized);
  const guest = await auth.api.signInAnonymous({ returnHeaders: true });
  const authorization = `Bearer ${guest.response.token}`;
  expect((await sendJson({ ...input, headers: { authorization } })).status).toBe(
    StatusMap.Forbidden,
  );
  const { ownerId, cookie } = await registeredAccount();
  expect((await sendJson({ ...input, headers: { cookie } })).status).toBe(StatusMap.Forbidden);
  expect(create).not.toHaveBeenCalled();
  const response = await sendJson({ ...input, headers: { cookie, origin: TEST_API_ORIGIN } });
  expect(response.status).toBe(StatusMap.OK);
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(create).toHaveBeenCalledWith(ownerId);
});

test('checkout rejects strangers, cross-origin cookies and client-supplied billing identities', async () => {
  const create = spyOn(service, 'checkout');
  expect((await sendJson(checkout)).status).toBe(StatusMap.Unauthorized);
  const guest = await auth.api.signInAnonymous({ returnHeaders: true });
  const authorization = `Bearer ${guest.response.token}`;
  expect((await sendJson({ ...checkout, headers: { authorization } })).status).toBe(
    StatusMap.Forbidden,
  );
  const { cookie } = await registeredAccount();
  const headers = { cookie, origin: TEST_API_ORIGIN };
  expect(
    (await sendJson({ ...checkout, headers: { cookie, origin: 'https://other.test' } })).status,
  ).toBe(StatusMap.Forbidden);
  for (const body of [{ planId: 'free' }, { planId: 'hobby', ownerId: 'another' }]) {
    expect((await sendJson({ ...checkout, headers, body })).status).toBe(StatusMap['Bad Request']);
  }
  expect(create).not.toHaveBeenCalled();
});

test('checkout binds the plan to the session owner and keeps the URL private', async () => {
  const { cookie, ownerId } = await registeredAccount();
  const create = spyOn(service, 'checkout').mockResolvedValue({
    url: 'https://example.test/checkout',
  });
  const response = await sendJson({ ...checkout, headers: { cookie, origin: TEST_API_ORIGIN } });
  expect(response.status).toBe(StatusMap.OK);
  expect(create).toHaveBeenCalledWith({ ownerId, planId: 'hobby' });
  expect(response.headers.get('cache-control')).toContain('no-store');
});
