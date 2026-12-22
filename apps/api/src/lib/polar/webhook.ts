import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import { Webhook, WebhookVerificationError } from 'standardwebhooks';
import { BadRequestError, UnauthorizedError } from '#lib/errors.ts';

const Envelope = Type.Object({
  type: Type.String({ minLength: 1 }),
  data: Type.Unknown(),
});

export class PolarWebhook {
  private readonly verifier: Webhook;

  constructor(secret: string) {
    this.verifier = new Webhook(secret);
  }

  async verify(request: Request) {
    const body = new Uint8Array(await request.arrayBuffer());
    const id = request.headers.get('webhook-id');
    if (!id) {
      throw new UnauthorizedError();
    }
    let event: unknown;
    try {
      event = this.verifier.verify(body, {
        'webhook-id': id,
        'webhook-timestamp': request.headers.get('webhook-timestamp') ?? '',
        'webhook-signature': request.headers.get('webhook-signature') ?? '',
      });
    } catch (error) {
      if (error instanceof WebhookVerificationError) {
        throw new UnauthorizedError();
      }
      if (error instanceof SyntaxError) {
        throw new BadRequestError();
      }
      throw error;
    }
    if (!Value.Check(Envelope, event)) {
      throw new BadRequestError();
    }
    return { id, type: event.type, data: event.data };
  }
}
