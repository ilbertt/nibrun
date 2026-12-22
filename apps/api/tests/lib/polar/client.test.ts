import { expect, test } from 'bun:test';
import { Type } from '@sinclair/typebox';
import { StatusMap } from 'elysia';
import { BadGatewayError } from '#lib/errors.ts';
import { PolarClient } from '#lib/polar/client.ts';
import { polarConfig } from '#lib/polar/config.ts';
import { sandbox } from '#tests/support/polar.ts';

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
});

test('only explicit production settings send credentials to the live API', async () => {
  const origins: string[] = [];
  for (const server of ['sandbox', 'production'] as const) {
    const client = new PolarClient({
      config: { ...sandbox, server },
      send(request) {
        origins.push(request.url);
        expect(request.headers.get('authorization')).toBe(`Bearer ${sandbox.accessToken}`);
        expect(request.redirect).toBe('error');
        return Promise.resolve(Response.json({ ok: true }));
      },
    });
    await client.request({ path: 'customers/', response: Type.Object({ ok: Type.Boolean() }) });
  }
  expect(origins).toEqual([
    'https://sandbox-api.polar.sh/v1/customers/',
    'https://api.polar.sh/v1/customers/',
  ]);
});

test('invalid upstream responses and errors never leak their contents', async () => {
  for (const status of [StatusMap.OK, StatusMap.Unauthorized]) {
    const client = new PolarClient({
      config: sandbox,
      send: () => Promise.resolve(Response.json({ detail: 'private' }, { status })),
    });
    const request = client.request({ path: 'customers/', response: Type.String() });
    await expect(request).rejects.toBeInstanceOf(BadGatewayError);
    await expect(request).rejects.not.toThrow('private');
  }
});
