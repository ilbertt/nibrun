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
    if (!delivery) {
      return;
    }
    const { id, event } = delivery;
    const target = billingTarget(event);
    if (!target) {
      return;
    }
    const { customerId, externalId } = target;
    if (!Value.Check(CustomerId, customerId)) {
      throw new BadRequestError();
    }
    if (externalId != null && typeof externalId !== 'string') {
      throw new BadRequestError();
    }
    if (!externalId) {
      return;
    }
    const ownerId = await owners.resolve({ externalId, customerId });
    if (
      ownerId &&
      (await events.record({ deliveryId: id, eventType: event.type, ownerId, customerId }))
    ) {
      await sync.refresh({ ownerId, customerId });
      await events.complete({ ownerId, deliveryId: id });
    }
  }
}

function billingTarget(event: webhooks.WebhookPayload) {
  if (event.type === 'customer.state_changed' || event.type === 'customer.deleted') {
    return { customerId: event.data.id, externalId: event.data.external_id };
  }
  if (!isSubscription(event)) {
    return null;
  }
  if (!event.data.customer) {
    throw new BadRequestError();
  }
  return { customerId: event.data.customer_id, externalId: event.data.customer.external_id };
}
