import type { webhooks } from '@polar-sh/sdk/2026-10';
import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import { BadRequestError, NotFoundError } from '#lib/errors.ts';
import type { PolarWebhook } from '#lib/polar/webhook.ts';
import type { BillingOwnersRepositoryContract } from '#repositories/billing-owners.repository.ts';
import type { PolarEventsRepositoryContract } from '#repositories/polar-events.repository.ts';
import { Service } from '#services/service.ts';
import type { SubscriptionSyncService } from '#services/subscription-sync.service.ts';

const CustomerId = Type.String({ format: 'uuid' });

function isSubscription(
  event: webhooks.WebhookPayload,
): event is Extract<webhooks.WebhookPayload, { type: `subscription.${string}` }> {
  return event.type.startsWith('subscription.');
}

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
    const delivery = await webhook.verify(request);
    if (!delivery || !isSubscription(delivery.event)) {
      return;
    }
    const { id } = delivery;
    const { type, data } = delivery.event;
    if (!Value.Check(CustomerId, data.customer_id) || !data.customer) {
      throw new BadRequestError();
    }
    const externalId = data.customer.external_id;
    if (externalId != null && typeof externalId !== 'string') {
      throw new BadRequestError();
    }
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
