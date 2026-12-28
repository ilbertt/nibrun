import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { StatusMap } from 'elysia';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, routesUnder, sendJson } from '#tests/controllers/support/api.ts';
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

const resource = { method: 'PATCH', url: `${ORIGIN}/api/billing` };
const changes = BillingServicePlugin.decorator.billingChangesService;
const expected = { planId: 'hobby', addOns: { alwaysOn: 0, memoryMib: 0 } } as const;
const confirmation = { expected, addOns: { memoryMib: 512 }, monthlyUsd: 7 };

test('only the registered owner can confirm a priced billing patch', async () => {
  const { cookie, ownerId } = await registeredAccount();
  const patch = spyOn(changes, 'patch').mockResolvedValue(null);
  const input = { ...resource, body: confirmation };
  const headers = { cookie, origin: TEST_API_ORIGIN };
  expect((await sendJson(input)).status).toBe(StatusMap.Unauthorized);
  expect((await sendJson({ ...input, headers: { cookie } })).status).toBe(StatusMap.Forbidden);
  expect(
    (await sendJson({ ...input, headers, body: { ...confirmation, ownerId: 'other' } })).status,
  ).toBe(StatusMap['Bad Request']);
  expect(patch).not.toHaveBeenCalled();
  expect((await sendJson({ ...input, headers })).status).toBe(StatusMap['No Content']);
  expect(patch).toHaveBeenCalledWith({ ownerId, change: confirmation });
});

test('a body preview returns the projected bill without requiring a confirmed price', async () => {
  const { cookie, ownerId } = await registeredAccount();
  const projection = {
    planId: 'hobby',
    addOns: { alwaysOn: 0, memoryMib: 512 },
    expected,
    baseMonthlyUsd: 5,
    addOnsMonthlyUsd: 2,
    monthlyUsd: 7,
    limits: { apps: null, awake: 5, alwaysOn: 1, customDomains: 2, extraMemoryMib: 512 },
    checkoutRequired: false,
    cancelAtPeriodEnd: false,
  } as const;
  const patch = spyOn(changes, 'patch').mockResolvedValue(projection);
  const body = { preview: true, addOns: { memoryMib: 512 } };
  expect((await sendJson({ ...resource, body })).status).toBe(StatusMap.Unauthorized);
  const response = await sendJson({
    ...resource,
    headers: { cookie, origin: TEST_API_ORIGIN },
    body,
  });
  expect(response.status).toBe(StatusMap.OK);
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(await response.json()).toEqual(projection);
  expect(patch).toHaveBeenCalledWith({ ownerId, change: body });
});

test('a query flag or malformed preview cannot reach the write path', async () => {
  const { cookie } = await registeredAccount();
  const headers = { cookie, origin: TEST_API_ORIGIN };
  const patch = spyOn(changes, 'patch').mockResolvedValue(null);
  const input = { ...resource, headers };
  const query = await sendJson({
    ...input,
    url: `${resource.url}?preview=true`,
    body: confirmation,
  });
  expect(query.status).toBe(StatusMap['Bad Request']);
  for (const body of [
    { addOns: { memoryMib: 512 } },
    { preview: true, addOns: { memoryMib: 128 } },
    { preview: true, addOns: { alwaysOn: -1 } },
    { preview: true, addOns: { alwaysOn: 1.5 } },
    { preview: true, addOns: {}, monthlyUsd: 0 },
    { preview: true, addOns: { units: 2 } },
    { ...confirmation, preview: 'true' },
  ]) {
    expect((await sendJson({ ...input, body })).status).toBe(StatusMap['Bad Request']);
  }
  expect(patch).not.toHaveBeenCalled();
  expect(routesUnder('/api/billing/preview')).toEqual([]);
  expect(routesUnder('/api/billing/add-ons')).toEqual([]);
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
