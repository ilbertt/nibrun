import { runMigrations } from '#db/migrate.ts';
import { env } from '#lib/env.ts';
import { createLogger } from '#lib/logger.ts';

await runMigrations();

// Imported dynamically so the migrations run before the app opens its pool.
const { createPublicApp, listenInternal } = await import('#app.ts');
const { billingMetrics, polarReconciliation } = await import('#services/plugins.ts');

if (env.AGENT_SOCKET) {
  listenInternal(env.AGENT_SOCKET);
}

if (env.BILLING_METRICS_PORT) {
  Bun.serve({
    port: env.BILLING_METRICS_PORT,
    async fetch(request) {
      if (request.method !== 'GET' || new URL(request.url).pathname !== '/metrics') {
        return new Response(null, { status: 404 });
      }
      return new Response(await billingMetrics.scrape(), {
        headers: { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' },
      });
    },
    error: () => new Response(null, { status: 503 }),
  });
}

const { server } = createPublicApp()
  .onStart(() => polarReconciliation?.start())
  .onStop(() => polarReconciliation?.stop())
  .listen({ port: env.PORT, hostname: '0.0.0.0' });

createLogger('api').info(`listening on ${server!.url.origin}`);
