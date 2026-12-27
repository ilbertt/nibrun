import type { models } from '@polar-sh/sdk/2026-10';
import { createCheckouts } from '@polar-sh/sdk/2026-10/services/checkouts';
import { createCustomerSessions } from '@polar-sh/sdk/2026-10/services/customer_sessions';
import {
  listSubscriptions,
  updateSubscriptions,
} from '@polar-sh/sdk/2026-10/services/subscriptions';
import type { models as grantModels } from '@polar-sh/sdk/2027-01';
import { listBenefitGrants } from '@polar-sh/sdk/2027-01/services/benefit_grants';
import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { BadGatewayError } from '#lib/errors.ts';
import { type createPolarClient, polarRequest } from '#lib/polar/client.ts';

const PAGE_SIZE = 100;
const Id = Type.String({ format: 'uuid' });
const Timestamp = Type.String({ format: 'date-time' });
export type PolarSubscription = models.Subscription;
export type PolarGrant = grantModels.BenefitGrant;

function validGrant(row: PolarGrant) {
  return (
    Value.Check(Id, row?.id) &&
    Value.Check(Id, row.customer_id) &&
    row.customer?.id === row.customer_id &&
    (row.customer.type === 'individual' || row.customer.type === 'team') &&
    (row.customer.external_id == null || typeof row.customer.external_id === 'string') &&
    Value.Check(Id, row.benefit_id) &&
    row.benefit?.id === row.benefit_id &&
    typeof row.benefit.type === 'string' &&
    (row.manually_granted_at === null || Value.Check(Timestamp, row.manually_granted_at)) &&
    row.manually_revoked_at === null &&
    row.is_granted === true &&
    row.is_revoked === false
  );
}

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

type CheckoutAddOns = { units: number; alwaysOn: number; memoryMib: number };
type Checkout = {
  ownerId: OwnerId;
  productId: string;
  returnUrl: string;
  addOns?: CheckoutAddOns;
};
type UpdateUnits = { subscriptionId: string; units: number };
type Portal = Pick<Checkout, 'ownerId' | 'returnUrl'>;
const SessionUrl = Type.String({ pattern: '^https://[^/]+/' });

function sessionUrl(url: string) {
  if (!Value.Check(SessionUrl, url)) {
    throw new BadGatewayError('Invalid Polar session URL.');
  }
  return url;
}

export abstract class PolarRepositoryContract {
  abstract grants(ownerId: OwnerId | null): AsyncIterable<PolarGrant>;
  abstract subscriptions(ownerId: OwnerId | null): AsyncIterable<PolarSubscription>;
  abstract updateUnits(input: UpdateUnits): Promise<PolarSubscription>;
  abstract checkout(input: Checkout): Promise<string>;
  abstract portal(input: Portal): Promise<string>;
}

export class PolarRepository implements PolarRepositoryContract {
  constructor(private readonly client: ReturnType<typeof createPolarClient>) {}

  async *grants(ownerId: OwnerId | null) {
    const list = listBenefitGrants(this.client.grants);
    let lastPage = 1;
    for (let page = 1; page <= lastPage; page++) {
      const result = await polarRequest(() =>
        list({ external_customer_id: ownerId, is_granted: true, page, limit: PAGE_SIZE }),
      );
      if (
        !Array.isArray(result?.items) ||
        !result.items.every(validGrant) ||
        !Number.isSafeInteger(result.pagination?.max_page) ||
        result.pagination.max_page < 0
      ) {
        throw new BadGatewayError('Invalid Polar grant page.');
      }
      yield* result.items;
      lastPage = result.pagination.max_page;
    }
  }

  async portal({ ownerId, returnUrl }: Portal) {
    const result = await polarRequest(() =>
      createCustomerSessions(this.client.billing)({
        external_customer_id: ownerId,
        return_url: returnUrl,
      }),
    );
    return sessionUrl(result?.customer_portal_url);
  }

  async updateUnits({ subscriptionId, units }: UpdateUnits) {
    const result = await polarRequest(() =>
      updateSubscriptions(this.client.billing)(subscriptionId, {
        units,
        // invoice charges the prorated difference now; the organization default does not.
        proration_behavior: 'invoice',
      }),
    );
    if (!validSubscription(result) || result.id !== subscriptionId || result.units !== units) {
      throw new BadGatewayError('Invalid Polar subscription.');
    }
    return result;
  }

  async checkout({ ownerId, productId, returnUrl, addOns }: Checkout) {
    const units = addOns === undefined ? 1 : addOns.units;
    const result = await polarRequest(() =>
      createCheckouts(this.client.billing)({
        products: [productId],
        external_customer_id: ownerId,
        success_url: returnUrl,
        return_url: returnUrl,
        units,
        min_units: units,
        max_units: units,
        ...(addOns === undefined
          ? {}
          : {
              metadata: {
                nibrun_always_on: addOns.alwaysOn,
                nibrun_memory_mib: addOns.memoryMib,
              },
            }),
      }),
    );
    return sessionUrl(result?.url);
  }

  async *subscriptions(ownerId: OwnerId | null) {
    const list = listSubscriptions(this.client.billing);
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
