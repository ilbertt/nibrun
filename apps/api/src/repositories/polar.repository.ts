import { type Static, Type } from '@sinclair/typebox';
import type { OwnerId } from '#lib/api/identifiers.ts';
import type { PolarClient } from '#lib/polar/client.ts';

const Id = Type.String({ format: 'uuid' });
const Timestamp = Type.String({ format: 'date-time' });
const Subscription = Type.Object({
  id: Id,
  product_id: Id,
  customer_id: Id,
  customer: Type.Object({ external_id: Type.Union([Type.String(), Type.Null()]) }),
  status: Type.String(),
  created_at: Timestamp,
  current_period_end: Type.Union([Timestamp, Type.Null()]),
  cancel_at_period_end: Type.Boolean(),
  ends_at: Type.Union([Timestamp, Type.Null()]),
});
const SubscriptionPage = Type.Object({
  items: Type.Array(Subscription),
  pagination: Type.Object({ max_page: Type.Integer({ minimum: 0 }) }),
});

export type PolarSubscription = Static<typeof Subscription>;

type Checkout = { ownerId: OwnerId; productId: string; returnUrl: string };
type Portal = Pick<Checkout, 'ownerId' | 'returnUrl'>;
const SessionUrl = Type.String({ pattern: '^https://[^/]+/' });

export abstract class PolarRepositoryContract {
  abstract subscriptions(ownerId: OwnerId | null): AsyncIterable<PolarSubscription>;
  abstract checkout(input: Checkout): Promise<string>;
  abstract portal(input: Portal): Promise<string>;
}

export class PolarRepository implements PolarRepositoryContract {
  constructor(private readonly client: PolarClient) {}

  async portal({ ownerId, returnUrl }: Portal) {
    const result = await this.client.request({
      path: 'customer-sessions/',
      response: Type.Object({ customer_portal_url: SessionUrl }),
      body: { external_customer_id: ownerId, return_url: returnUrl },
    });
    return result.customer_portal_url;
  }

  async checkout({ ownerId, productId, returnUrl }: Checkout) {
    const result = await this.client.request({
      path: 'checkouts/',
      response: Type.Object({ url: SessionUrl }),
      body: {
        products: [productId],
        external_customer_id: ownerId,
        success_url: returnUrl,
        return_url: returnUrl,
        units: 1,
        min_units: 1,
        max_units: 1,
      },
    });
    return result.url;
  }

  async *subscriptions(ownerId: OwnerId | null) {
    const query = new URLSearchParams({ limit: '100' });
    if (ownerId !== null) {
      query.set('external_customer_id', ownerId);
    }
    let lastPage = 1;
    for (let page = 1; page <= lastPage; page++) {
      query.set('page', String(page));
      const result = await this.client.request({
        path: 'subscriptions/',
        query,
        response: SubscriptionPage,
      });
      yield* result.items;
      lastPage = result.pagination.max_page;
    }
  }
}
