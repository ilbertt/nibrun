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
