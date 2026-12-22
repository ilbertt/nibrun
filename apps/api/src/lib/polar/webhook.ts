import { webhooks } from '@polar-sh/sdk/2026-10';
import { BadRequestError, UnauthorizedError } from '#lib/errors.ts';

export class PolarWebhook {
  constructor(private readonly secret: string) {}

  async verify(request: Request) {
    const body = new Uint8Array(await request.arrayBuffer());
    const id = request.headers.get('webhook-id');
    if (!id) {
      throw new UnauthorizedError();
    }
    try {
      const event = await webhooks.validateEvent(
        body,
        {
          'webhook-id': id,
          'webhook-timestamp': request.headers.get('webhook-timestamp') ?? '',
          'webhook-signature': request.headers.get('webhook-signature') ?? '',
        },
        this.secret,
      );
      if (!event.data) {
        throw new BadRequestError();
      }
      return { id, event };
    } catch (error) {
      if (error instanceof webhooks.PolarWebhookVerificationError) {
        throw new UnauthorizedError();
      }
      if (error instanceof webhooks.PolarWebhookUnknownTypeError && error.eventType) {
        return null;
      }
      if (error instanceof webhooks.PolarWebhookError) {
        throw new BadRequestError();
      }
      throw error;
    }
  }
}
