import type { models, PolarCore } from '@polar-sh/sdk/2026-10';
import { createCheckouts } from '@polar-sh/sdk/2026-10/services/checkouts';
import { createCustomerSessions } from '@polar-sh/sdk/2026-10/services/customer_sessions';
import { listSubscriptions } from '@polar-sh/sdk/2026-10/services/subscriptions';
import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { BadGatewayError } from '#lib/errors.ts';
import { polarRequest } from '#lib/polar/client.ts';

const PAGE_SIZE = 100;
const Id = Type.String({ format: 'uuid' });
const Timestamp = Type.String({ format: 'date-time' });
export type PolarSubscription = models.Subscription;

// The SDK types JSON but does not validate it before returning it.
function validSubscription(row: PolarSubscription) {
  return (
    Value.Check(Id, row?.id) &&
    Value.Check(Id, row.product_id) &&
    Value.Check(Id, row.customer_id) &&
    row.customer &&
    (row.customer.external_id == null || typeof row.customer.external_id === 'string') &&
    typeof row.status === 'string' &&
    typeof row.cancel_at_period_end === 'boolean' &&
    Value.Check(Timestamp, row.created_at) &&
    Value.Check(Timestamp, row.current_period_end) &&
    (row.ends_at === null || Value.Check(Timestamp, row.ends_at))
  );
}

type Checkout = { ownerId: OwnerId; productId: string; returnUrl: string };
type Portal = Pick<Checkout, 'ownerId' | 'returnUrl'>;
const SessionUrl = Type.String({ pattern: '^https://[^/]+/' });

function sessionUrl(url: string) {
  if (!Value.Check(SessionUrl, url)) {
    throw new BadGatewayError('Invalid Polar session URL.');
  }
  return url;
}

export abstract class PolarRepositoryContract {
  abstract subscriptions(ownerId: OwnerId | null): AsyncIterable<PolarSubscription>;
  abstract checkout(input: Checkout): Promise<string>;
  abstract portal(input: Portal): Promise<string>;
}

export class PolarRepository implements PolarRepositoryContract {
  constructor(private readonly client: PolarCore) {}

  async portal({ ownerId, returnUrl }: Portal) {
    const result = await polarRequest(() =>
      createCustomerSessions(this.client)({ external_customer_id: ownerId, return_url: returnUrl }),
    );
    return sessionUrl(result?.customer_portal_url);
  }

  async checkout({ ownerId, productId, returnUrl }: Checkout) {
    const result = await polarRequest(() =>
      createCheckouts(this.client)({
        products: [productId],
        external_customer_id: ownerId,
        success_url: returnUrl,
        return_url: returnUrl,
        units: 1,
        min_units: 1,
        max_units: 1,
      }),
    );
    return sessionUrl(result?.url);
  }

  async *subscriptions(ownerId: OwnerId | null) {
    const list = listSubscriptions(this.client);
    let lastPage = 1;
    for (let page = 1; page <= lastPage; page++) {
      const result = await polarRequest(() =>
        list({ external_customer_id: ownerId, page, limit: PAGE_SIZE }),
      );
      if (
        !Array.isArray(result?.items) ||
        !result.items.every(validSubscription) ||
        !Number.isSafeInteger(result.pagination?.max_page) ||
        result.pagination.max_page < 0
      ) {
        throw new BadGatewayError('Invalid Polar subscription page.');
      }
      yield* result.items;
      lastPage = result.pagination.max_page;
    }
  }
}
