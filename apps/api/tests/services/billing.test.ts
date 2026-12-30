import { afterEach, expect, mock, test } from 'bun:test';
import { Value } from '@sinclair/typebox/value';
import { OwnerIdSchema } from '#lib/api/identifiers.ts';
import { BadGatewayError, BadRequestError, ConflictError, NotFoundError } from '#lib/errors.ts';
import { PolarRepository } from '#repositories/polar.repository.ts';
import { BillingService } from '#services/billing.service.ts';
import { sandbox } from '#tests/support/polar.ts';
import { mockPolar } from '#tests/support/polar-http.ts';

afterEach(() => {
  mock.restore();
});

const ownerId = Value.Parse(OwnerIdSchema, 'owner');
const returnUrl = 'https://example.test/';

test('portal returns only the owner-specific URL, not the provider session token', async () => {
  const service = billing(async (request) => {
    expect(new URL(request.url).pathname).toBe('/v1/customer-sessions/');
    expect(await request.json()).toEqual({ external_customer_id: ownerId, return_url: returnUrl });
    return Response.json({ customer_portal_url: 'https://example.test/portal', token: 'private' });
  });
  expect(await service.portal(ownerId)).toEqual({ url: 'https://example.test/portal' });
  await expect(new BillingService(null).portal(ownerId)).rejects.toBeInstanceOf(NotFoundError);
});

function billing(send: (request: Request) => Promise<Response>) {
  const polar = new PolarRepository(mockPolar(send));
  return new BillingService({ polar, products: sandbox.products, returnUrl });
}

test('checkout uses a single base unit and a server-selected product, owner and redirect', async () => {
  const service = billing(async (request) => {
    if (request.method === 'GET') {
      return Response.json({ items: [], pagination: { max_page: 0 } });
    }
    expect(new URL(request.url).pathname).toBe('/v1/checkouts/');
    expect(await request.json()).toEqual({
      products: [sandbox.products.pro],
      external_customer_id: ownerId,
      success_url: returnUrl,
      return_url: returnUrl,
      units: 1,
      min_units: 1,
      max_units: 1,
    });
    return Response.json({ url: 'https://example.test/checkout', token: 'private' });
  });
  expect(await service.checkout({ ownerId, planId: 'pro' })).toEqual({
    url: 'https://example.test/checkout',
  });
});

test('checkout rejects a non-HTTPS provider session URL', async () => {
  const service = billing((request) =>
    Promise.resolve(
      Response.json(
        request.method === 'GET'
          ? { items: [], pagination: { max_page: 0 } }
          : { url: 'http://example.test/checkout' },
      ),
    ),
  );
  await expect(service.checkout({ ownerId, planId: 'hobby' })).rejects.toBeInstanceOf(
    BadGatewayError,
  );
});

test('checkout locks one base unit plus the purchased mix on every plan', async () => {
  const products = { ...sandbox.products, free: crypto.randomUUID() };
  const orders: unknown[] = [];
  const polar = new PolarRepository(
    mockPolar(async (request) => {
      if (request.method === 'GET') {
        return Response.json({ items: [], pagination: { max_page: 0 } });
      }
      orders.push(await request.json());
      return Response.json({ url: 'https://example.test/checkout' });
    }),
  );
  const service = new BillingService({ polar, products, returnUrl });
  const addOns = { alwaysOn: 2, memoryMib: 256 };
  await service.checkout({ ownerId, planId: 'free', addOns });
  await service.checkout({ ownerId, planId: 'hobby', addOns });
  await service.checkout({ ownerId, planId: 'pro', addOns });
  const metadata = { nibrun_always_on: 2, nibrun_memory_mib: 256 };
  expect(orders).toMatchObject([
    { products: [products.free], units: 4, min_units: 4, max_units: 4, metadata },
    { products: [products.hobby], units: 4, min_units: 4, max_units: 4, metadata },
    { products: [products.pro], units: 4, min_units: 4, max_units: 4, metadata },
  ]);
});

test('plain Free and unconfigured Free checkout never create Polar customers', async () => {
  const service = billing(() => {
    throw new Error('Unexpected request');
  });
  const input = { ownerId, planId: 'free' } as const;
  await expect(
    service.checkout({ ...input, addOns: { alwaysOn: 0, memoryMib: 0 } }),
  ).rejects.toBeInstanceOf(BadRequestError);
  await expect(
    service.checkout({ ...input, addOns: { alwaysOn: 1, memoryMib: 0 } }),
  ).rejects.toBeInstanceOf(NotFoundError);
});

test.each(['active', 'past_due', 'paused'])(
  'a %s subscription blocks another checkout even before the webhook arrives',
  async (status) => {
    const service = billing(() =>
      Promise.resolve(
        Response.json({
          pagination: { max_page: 1 },
          items: [
            {
              id: crypto.randomUUID(),
              customer_id: crypto.randomUUID(),
              customer: { external_id: ownerId },
              product_id: sandbox.products.hobby,
              status,
              created_at: '2026-01-01T00:00:00Z',
              current_period_end: '2099-01-01T00:00:00Z',
              ends_at: null,
              cancel_at_period_end: false,
            },
          ],
        }),
      ),
    );
    await expect(service.checkout({ ownerId, planId: 'pro' })).rejects.toBeInstanceOf(
      ConflictError,
    );
  },
);

test('checkout is unavailable when billing is disabled', async () => {
  await expect(
    new BillingService(null).checkout({ ownerId, planId: 'pro' }),
  ).rejects.toBeInstanceOf(NotFoundError);
});
