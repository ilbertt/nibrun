import { afterEach, expect, mock, test } from 'bun:test';
import { listSubscriptions } from '@polar-sh/sdk/2026-10/services/subscriptions';
import { StatusMap } from 'elysia';
import { BadGatewayError } from '#lib/errors.ts';
import { createPolarClient, polarRequest } from '#lib/polar/client.ts';
import { polarConfig } from '#lib/polar/config.ts';
import { sandbox } from '#tests/support/polar.ts';
import { mockPolar } from '#tests/support/polar-http.ts';

afterEach(() => {
  mock.restore();
});

test('billing is optional but partial or ambiguous settings cannot enable it', () => {
  expect(polarConfig({})).toBeNull();
  const env = {
    POLAR_ACCESS_TOKEN: sandbox.accessToken,
    POLAR_WEBHOOK_SECRET: sandbox.webhookSecret,
    POLAR_HOBBY_PRODUCT_ID: sandbox.products.hobby,
    POLAR_PRO_PRODUCT_ID: sandbox.products.pro,
  };
  expect(polarConfig(env)).toEqual(sandbox);
  expect(() => polarConfig({ ...env, POLAR_WEBHOOK_SECRET: '' })).toThrow();
  expect(() => polarConfig({ ...env, POLAR_SERVER: 'other' })).toThrow();
  expect(() => polarConfig({ ...env, POLAR_PRO_PRODUCT_ID: sandbox.products.hobby })).toThrow();
  expect(() => polarConfig({ ...env, POLAR_ADD_ONS_PRODUCT_ID: sandbox.products.pro })).toThrow();
  const free = crypto.randomUUID();
  expect(polarConfig({ ...env, POLAR_ADD_ONS_PRODUCT_ID: free })?.products.free).toBe(free);
});

test('only explicit production settings send credentials to the live API', async () => {
  const origins: string[] = [];
  mockPolar((request) => {
    origins.push(request.url);
    expect(request.headers.get('authorization')).toBe(`Bearer ${sandbox.accessToken}`);
    expect(request.headers.get('polar-version')).toBe('2026-10');
    expect(request.redirect).toBe('error');
    return Promise.resolve(Response.json({ items: [], pagination: { max_page: 0 } }));
  });
  for (const server of ['sandbox', 'production'] as const) {
    const client = createPolarClient({ ...sandbox, server });
    await listSubscriptions(client.billing)();
  }
  expect(origins.map((url) => new URL(url).origin)).toEqual([
    'https://sandbox-api.polar.sh',
    'https://api.polar.sh',
  ]);
});

test('invalid upstream responses and errors never leak their contents', async () => {
  for (const status of [StatusMap.OK, StatusMap.Unauthorized]) {
    const client = mockPolar(() => Promise.resolve(new Response('private', { status })));
    const request = polarRequest(() => listSubscriptions(client.billing)());
    await expect(request).rejects.toBeInstanceOf(BadGatewayError);
    await expect(request).rejects.not.toThrow('private');
  }
});
