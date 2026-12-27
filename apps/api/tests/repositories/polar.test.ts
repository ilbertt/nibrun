import { afterEach, expect, mock, test } from 'bun:test';
import { Value } from '@sinclair/typebox/value';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { BadGatewayError } from '#lib/errors.ts';
import { PolarRepository } from '#repositories/polar.repository.ts';
import { mockPolar } from '#tests/support/polar-http.ts';

const ownerId = Value.Parse(OwnerIdSchema, 'owner');
const returnUrl = 'https://example.test/return';
const productId = crypto.randomUUID();

function subscriptionBody({ id, units }: { id: string; units: number | null }) {
  return {
    id,
    customer_id: crypto.randomUUID(),
    customer: { external_id: ownerId },
    product_id: productId,
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    current_period_end: '2099-01-01T00:00:00Z',
    ends_at: null,
    cancel_at_period_end: false,
    units,
  };
}

afterEach(() => {
  mock.restore();
});

test('malformed provider pages cannot be interpreted as an empty or usable subscription list', async () => {
  for (const page of [
    { items: [], pagination: {} },
    { items: [{ id: 'private' }], pagination: { max_page: 1 } },
  ]) {
    const repository = new PolarRepository(mockPolar(() => Promise.resolve(Response.json(page))));
    await expect(repository.subscriptions(null).next()).rejects.toBeInstanceOf(BadGatewayError);
  }
});

test('a provider that ignores the new mix or cancellation cannot confirm an edit', async () => {
  const id = crypto.randomUUID();
  const row = subscriptionBody({ id, units: 2 });
  const repository = new PolarRepository(mockPolar(() => Promise.resolve(Response.json(row))));
  const subscription = await repository.subscription(id);
  const addOns = { alwaysOn: 1, memoryMib: 0 };
  await expect(repository.setMix({ subscription, addOns })).rejects.toBeInstanceOf(BadGatewayError);
  await expect(repository.cancelAtRenewal(id)).rejects.toBeInstanceOf(BadGatewayError);
});

test('a plan switch must confirm the new product and keep the billed quantity', async () => {
  const id = crypto.randomUUID();
  const row = subscriptionBody({ id, units: 2 });
  const target = crypto.randomUUID();
  const addOns = { alwaysOn: 1, memoryMib: 0 };
  const metadata = { nibrun_always_on: 1, nibrun_memory_mib: 0 };
  for (const result of [
    { ...row, metadata },
    { ...row, metadata, product_id: target, units: 1 },
  ]) {
    const repository = new PolarRepository(
      mockPolar(async (request) => {
        if (request.method === 'GET') {
          return Response.json(row);
        }
        expect(await request.json()).toEqual({
          product_id: target,
          proration_behavior: 'invoice',
          metadata,
        });
        return Response.json(result);
      }),
    );
    const subscription = await repository.subscription(id);
    await expect(
      repository.setMix({ subscription, addOns, productId: target }),
    ).rejects.toBeInstanceOf(BadGatewayError);
  }
});

test('updateUnits invoices the requested quantity now and returns that subscription', async () => {
  const subscriptionId = crypto.randomUUID();
  const units = 4;
  const repository = new PolarRepository(
    mockPolar(async (request) => {
      expect(request.method).toBe('PATCH');
      expect(new URL(request.url).pathname).toBe(`/v1/subscriptions/${subscriptionId}`);
      expect(request.headers.get('polar-version')).toBe('2026-10');
      expect(await request.json()).toEqual({ units, proration_behavior: 'invoice' });
      return Response.json(subscriptionBody({ id: subscriptionId, units }));
    }),
  );
  expect(await repository.updateUnits({ subscriptionId, units })).toMatchObject({
    id: subscriptionId,
    units,
  });
});

test('updateUnits rejects a subscription that is not the requested quantity', async () => {
  const subscriptionId = crypto.randomUUID();
  const units = 4;
  const secret = 'raw-subscription-secret';
  const foreignId = crypto.randomUUID();
  for (const body of [
    { ...subscriptionBody({ id: foreignId, units }), note: secret },
    { ...subscriptionBody({ id: subscriptionId, units: units - 1 }), note: secret },
    { ...subscriptionBody({ id: subscriptionId, units: null }), note: secret },
    { id: subscriptionId, units, note: secret },
  ]) {
    const repository = new PolarRepository(mockPolar(() => Promise.resolve(Response.json(body))));
    const failure = await rejected(repository.updateUnits({ subscriptionId, units }));
    expect(failure).toBeInstanceOf(BadGatewayError);
    expect(failure).toMatchObject({ message: 'Invalid Polar subscription.' });
    expect(JSON.stringify(failure)).not.toContain(secret);
  }
});

test('updateUnits hides a failed immediate charge', async () => {
  const secret = 'card-declined-secret';
  const repository = new PolarRepository(
    mockPolar(() => Promise.resolve(Response.json({ detail: secret }, { status: 402 }))),
  );
  const failure = await rejected(
    repository.updateUnits({ subscriptionId: crypto.randomUUID(), units: 2 }),
  );
  expect(failure).toBeInstanceOf(BadGatewayError);
  expect(failure).toMatchObject({ message: 'Polar request failed.' });
  expect(
    `${failure instanceof Error ? failure.message : ''} ${JSON.stringify(failure)}`,
  ).not.toContain(secret);
});

test('checkout keeps one locked unit when no add-ons are supplied', async () => {
  const repository = new PolarRepository(
    mockPolar(async (request) => {
      expect(new URL(request.url).pathname).toBe('/v1/checkouts/');
      expect(await request.json()).toEqual({
        products: [productId],
        external_customer_id: ownerId,
        success_url: returnUrl,
        return_url: returnUrl,
        units: 1,
        min_units: 1,
        max_units: 1,
      });
      return Response.json({ url: 'https://example.test/checkout' });
    }),
  );
  expect(await repository.checkout({ ownerId, productId, returnUrl })).toBe(
    'https://example.test/checkout',
  );
});

test('checkout locks add-on units and records always-on and memory as integers', async () => {
  const addOns = { units: 3, alwaysOn: 0, memoryMib: 512 };
  const repository = new PolarRepository(
    mockPolar(async (request) => {
      const body = await request.json();
      expect(body).toEqual({
        products: [productId],
        external_customer_id: ownerId,
        success_url: returnUrl,
        return_url: returnUrl,
        units: addOns.units,
        min_units: addOns.units,
        max_units: addOns.units,
        metadata: {
          nibrun_always_on: addOns.alwaysOn,
          nibrun_memory_mib: addOns.memoryMib,
        },
      });
      expect(Number.isInteger(body.metadata.nibrun_always_on)).toBe(true);
      expect(Number.isInteger(body.metadata.nibrun_memory_mib)).toBe(true);
      return Response.json({ url: 'https://example.test/checkout' });
    }),
  );
  expect(await repository.checkout({ ownerId, productId, returnUrl, addOns })).toBe(
    'https://example.test/checkout',
  );
});

async function rejected(pending: Promise<unknown>) {
  try {
    await pending;
  } catch (error) {
    return error;
  }
  throw new Error('expected the Polar adapter to reject');
}
