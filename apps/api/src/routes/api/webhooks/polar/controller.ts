import { Elysia, StatusMap } from 'elysia';
import { PolarWebhooksServicePlugin } from '#services/plugins.ts';

export const PolarWebhookController = new Elysia().use(PolarWebhooksServicePlugin).post(
  '/webhooks/polar',
  async function receivePolarWebhook({ request, polarWebhooksService }) {
    await polarWebhooksService.receive(request);
    return new Response(null, { status: StatusMap['No Content'] });
  },
  { parse: 'none', detail: { hide: true } },
);
