import { Elysia, StatusMap } from 'elysia';
import { billingMetrics, PolarWebhooksServicePlugin } from '#services/plugins.ts';

export const PolarWebhookController = new Elysia().use(PolarWebhooksServicePlugin).post(
  '/webhooks/polar',
  async function receivePolarWebhook({ request, polarWebhooksService }) {
    try {
      await polarWebhooksService.receive(request);
    } catch (error) {
      billingMetrics.webhookFailed();
      throw error;
    }
    return new Response(null, { status: StatusMap['No Content'] });
  },
  { parse: 'none', detail: { hide: true } },
);
