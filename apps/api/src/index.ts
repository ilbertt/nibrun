import { runMigrations } from '#db/migrate.ts';
import { env } from '#lib/env.ts';
import { createLogger } from '#lib/logger.ts';

await runMigrations();

// Imported dynamically so the migrations run before the app opens its pool.
const { createPublicApp, listenInternal } = await import('#app.ts');
const { polarReconciliation } = await import('#services/plugins.ts');

if (env.AGENT_SOCKET) {
  listenInternal(env.AGENT_SOCKET);
}

const { server } = createPublicApp()
  .onStart(() => polarReconciliation?.start())
  .onStop(() => polarReconciliation?.stop())
  .listen({ port: env.PORT, hostname: '0.0.0.0' });

createLogger('api').info(`listening on ${server!.url.origin}`);
