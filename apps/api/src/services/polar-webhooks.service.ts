import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import { BadRequestError, NotFoundError } from '#lib/errors.ts';
import type { PolarWebhook } from '#lib/polar/webhook.ts';
import type { BillingOwnersRepositoryContract } from '#repositories/billing-owners.repository.ts';
import type { PolarEventsRepositoryContract } from '#repositories/polar-events.repository.ts';
import { Service } from '#services/service.ts';
import type { SubscriptionSyncService } from '#services/subscription-sync.service.ts';

const SubscriptionEvent = Type.Object({
  customer_id: Type.String({ format: 'uuid' }),
  customer: Type.Object({ external_id: Type.Union([Type.String(), Type.Null()]) }),
});

export class PolarWebhooksService extends Service {
  constructor(
    private readonly deps: {
      webhook: PolarWebhook | null;
      owners: BillingOwnersRepositoryContract;
      events: PolarEventsRepositoryContract;
      sync: Pick<SubscriptionSyncService, 'refresh'> | null;
    },
  ) {
    super();
  }

  async receive(request: Request) {
    const { webhook, owners, events, sync } = this.deps;
    if (!webhook || !sync) {
      throw new NotFoundError();
    }
    const { id, type, data } = await webhook.verify(request);
    if (!type.startsWith('subscription.')) {
      return;
    }
    if (!Value.Check(SubscriptionEvent, data)) {
      throw new BadRequestError();
    }
    const externalId = data.customer.external_id;
    if (!externalId) {
      return;
    }
    const customerId = data.customer_id;
    const ownerId = await owners.resolve({ externalId, customerId });
    if (
      ownerId &&
      (await events.record({ deliveryId: id, eventType: type, ownerId, customerId }))
    ) {
      await sync.refresh({ ownerId, customerId });
      await events.complete({ ownerId, deliveryId: id });
    }
  }
}
