import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import {
  APP_QUOTA_EXCEEDED_CODE,
  MAX_PAID_PORTS_REQUEST,
  MAX_PAID_RESOURCE_AMOUNT,
  MIN_PAID_PORTS_REQUEST,
} from '@repo/api-constants';
import { StatusMap } from 'elysia';
import { AppQuotaExceededError } from '#lib/app-quota.ts';
import { NotFoundError } from '#lib/errors.ts';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, sendJson } from '#tests/controllers/support/api.ts';
import {
  APP_PAID_REQUESTS,
  CUSTOM_BUCKET_REQUEST,
  EXTRA_PUBLIC_PORT_REQUEST,
  paidRequestBody,
  RESOURCES_REQUEST,
} from '#tests/support/paid-requests.ts';

const { auth, AppsServicePlugin, PaidRequestsServicePlugin } = await import('#services/plugins.ts');
const URL = `${ORIGIN}/api/paid-requests`;
const REQUEST = { requestType: 'apps' as const, requestedAppsAmount: 10 };
const APPS_ALLOWED = 3;
const FRACTIONAL_REQUEST_AMOUNT = 1.5;

afterEach(function restoreMocks() {
  mock.restore();
});

test.each(['apps', ...APP_PAID_REQUESTS.map((request) => request.requestType)])(
  'paid %s requests require a registered account',
  async (requestType) => {
    const body =
      requestType === 'apps'
        ? { requestedAppsAmount: REQUEST.requestedAppsAmount }
        : paidRequestBody(
            APP_PAID_REQUESTS.find((request) => request.requestType === requestType)!,
          );
    expect(
      (
        await sendJson({
          method: 'PUT',
          url: `${URL}/${requestType}`,
          body,
        })
      ).status,
    ).toBe(StatusMap.Unauthorized);
    const anonymous = await auth.api.signInAnonymous({ returnHeaders: true });
    const headers = { authorization: `Bearer ${anonymous.response.token}` };
    expect(
      (
        await sendJson({
          method: 'PUT',
          url: `${URL}/${requestType}`,
          body,
          headers,
        })
      ).status,
    ).toBe(StatusMap.Forbidden);
  },
);

test.each(APP_PAID_REQUESTS)(
  'a $requestType request includes its app and authenticated owner',
  async (request) => {
    const account = await registeredAccount();
    const save = spyOn(
      PaidRequestsServicePlugin.decorator.paidRequestsService,
      'save',
    ).mockResolvedValue(request);
    const response = await sendJson({
      method: 'PUT',
      url: `${URL}/${request.requestType}`,
      body: paidRequestBody(request),
      headers: { cookie: account.cookie },
    });
    expect(response.status).toBe(StatusMap.OK);
    expect(await response.json()).toEqual(request);
    expect(save).toHaveBeenCalledWith({ ownerId: account.ownerId, request });
  },
);

test.each(APP_PAID_REQUESTS)(
  'a $requestType request refuses app counts, credentials and owner spoofing',
  async (request) => {
    const account = await registeredAccount();
    const save = spyOn(PaidRequestsServicePlugin.decorator.paidRequestsService, 'save');
    for (const body of [
      {},
      { appId: null },
      { appId: '' },
      { appId: 123 },
      { ...paidRequestBody(request), requestedAppsAmount: 10 },
      { ...paidRequestBody(request), ownerId: 'someone-else' },
      { ...paidRequestBody(request), bucket: 'customer-data', secretAccessKey: 'private' },
    ]) {
      const response = await sendJson({
        method: 'PUT',
        url: `${URL}/${request.requestType}`,
        body,
        headers: { cookie: account.cookie },
      });
      expect(response.status).toBe(StatusMap['Bad Request']);
    }
    expect(save).not.toHaveBeenCalled();
  },
);

test.each(APP_PAID_REQUESTS)(
  'a $requestType request cannot distinguish missing apps from apps owned by someone else',
  async (request) => {
    const account = await registeredAccount();
    spyOn(PaidRequestsServicePlugin.decorator.paidRequestsService, 'save').mockRejectedValue(
      new NotFoundError(),
    );
    const response = await sendJson({
      method: 'PUT',
      url: `${URL}/${request.requestType}`,
      body: paidRequestBody(request),
      headers: { cookie: account.cookie },
    });
    expect(response.status).toBe(StatusMap['Not Found']);
  },
);

test('saving a request uses the authenticated owner', async () => {
  const account = await registeredAccount();
  const headers = { cookie: account.cookie };
  const service = PaidRequestsServicePlugin.decorator.paidRequestsService;
  const save = spyOn(service, 'save').mockResolvedValue(REQUEST);
  const saved = await sendJson({
    method: 'PUT',
    url: `${URL}/apps`,
    body: { requestedAppsAmount: REQUEST.requestedAppsAmount },
    headers,
  });
  expect(saved.status).toBe(StatusMap.OK);
  expect(await saved.json()).toEqual(REQUEST);
  expect(save).toHaveBeenCalledWith({ ownerId: account.ownerId, request: REQUEST });
});

test.each(['requestedVcpuCount', 'requestedMemoryMib', 'requestedVolumeGib'])(
  'resource requests validate %s as a required positive whole total',
  async (field) => {
    const account = await registeredAccount();
    const save = spyOn(PaidRequestsServicePlugin.decorator.paidRequestsService, 'save');
    for (const amount of [
      undefined,
      null,
      0,
      -1,
      FRACTIONAL_REQUEST_AMOUNT,
      '1',
      MAX_PAID_RESOURCE_AMOUNT + 1,
    ]) {
      const response = await sendJson({
        method: 'PUT',
        url: `${URL}/resources`,
        body: { ...paidRequestBody(RESOURCES_REQUEST), [field]: amount },
        headers: { cookie: account.cookie },
      });
      expect(response.status).toBe(StatusMap['Bad Request']);
    }
    expect(save).not.toHaveBeenCalled();
  },
);

test('all-zero resource amounts return a client error', async () => {
  const account = await registeredAccount();
  const response = await sendJson({
    method: 'PUT',
    url: `${URL}/resources`,
    body: {
      appId: RESOURCES_REQUEST.appId,
      requestedVcpuCount: 0,
      requestedMemoryMib: 0,
      requestedVolumeGib: 0,
    },
    headers: { cookie: account.cookie },
  });
  expect(response.status).toBe(StatusMap['Bad Request']);
});

test('the API refuses unsupported types, invalid totals and owner spoofing', async () => {
  const account = await registeredAccount();
  const headers = { cookie: account.cookie };
  const save = spyOn(
    PaidRequestsServicePlugin.decorator.paidRequestsService,
    'save',
  ).mockResolvedValue(REQUEST);
  for (const body of [
    { requestedAppsAmount: 0 },
    { requestedAppsAmount: 101 },
    { requestedAppsAmount: 1.5 },
    { requestedAppsAmount: '10' },
    { requestedAppsAmount: null },
    {},
    { amount: 10 },
    { requestedAppsAmount: 10, ownerId: 'someone-else' },
    { requestedAppsAmount: 10, appId: CUSTOM_BUCKET_REQUEST.appId },
  ]) {
    expect((await sendJson({ method: 'PUT', url: `${URL}/apps`, body, headers })).status).toBe(
      StatusMap['Bad Request'],
    );
  }
  expect(
    (
      await sendJson({
        method: 'PUT',
        url: `${URL}/unknown-feature`,
        body: { requestedAppsAmount: 10 },
        headers,
      })
    ).status,
  ).toBe(StatusMap['Bad Request']);
  expect(save).not.toHaveBeenCalled();
});

test('a quota refusal carries the account limit without a coming-soon question', async () => {
  const account = await registeredAccount();
  const refusal = new AppQuotaExceededError(APPS_ALLOWED);
  spyOn(AppsServicePlugin.decorator.appsService, 'create').mockRejectedValue(refusal);
  const response = await sendJson({
    method: 'POST',
    url: `${ORIGIN}/api/apps`,
    body: { name: 'one-more' },
    headers: { cookie: account.cookie },
  });
  expect(response.status).toBe(StatusMap.Forbidden);
  const body = await response.json();
  expect(body).toEqual({
    error: `This account can have ${APPS_ALLOWED} apps.`,
    code: APP_QUOTA_EXCEEDED_CODE,
    appsAllowed: APPS_ALLOWED,
  });
  expect(JSON.stringify(body)).not.toContain('coming');
  expect(JSON.stringify(body)).not.toContain('paid-request');
});

test('extra port requests require a positive whole total', async () => {
  const account = await registeredAccount();
  const save = spyOn(PaidRequestsServicePlugin.decorator.paidRequestsService, 'save');
  for (const requestedPortsAmount of [
    undefined,
    null,
    0,
    -1,
    FRACTIONAL_REQUEST_AMOUNT,
    '2',
    MAX_PAID_PORTS_REQUEST + 1,
  ]) {
    const response = await sendJson({
      method: 'PUT',
      url: `${URL}/${EXTRA_PUBLIC_PORT_REQUEST.requestType}`,
      body: { appId: EXTRA_PUBLIC_PORT_REQUEST.appId, requestedPortsAmount },
      headers: { cookie: account.cookie },
    });
    expect(response.status).toBe(StatusMap['Bad Request']);
  }
  expect(save).not.toHaveBeenCalled();
});

test.each(APP_PAID_REQUESTS.filter((request) => request.requestType !== 'extra-public-port'))(
  'port quantities cannot be attached to $requestType requests',
  async (request) => {
    const account = await registeredAccount();
    const response = await sendJson({
      method: 'PUT',
      url: `${URL}/${request.requestType}`,
      body: { ...paidRequestBody(request), requestedPortsAmount: 2 },
      headers: { cookie: account.cookie },
    });
    expect(response.status).toBe(StatusMap['Bad Request']);
  },
);

test.each([MIN_PAID_PORTS_REQUEST, MAX_PAID_PORTS_REQUEST])(
  'extra port requests accept a total of %s',
  async (requestedPortsAmount) => {
    const account = await registeredAccount();
    const request = { ...EXTRA_PUBLIC_PORT_REQUEST, requestedPortsAmount };
    const save = spyOn(
      PaidRequestsServicePlugin.decorator.paidRequestsService,
      'save',
    ).mockResolvedValue(request);
    const response = await sendJson({
      method: 'PUT',
      url: `${URL}/${request.requestType}`,
      body: paidRequestBody(request),
      headers: { cookie: account.cookie },
    });
    expect(response.status).toBe(StatusMap.OK);
    expect(await response.json()).toEqual(request);
    expect(save).toHaveBeenCalledWith({ ownerId: account.ownerId, request });
  },
);
