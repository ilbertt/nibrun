import { runMigrations } from '#db/migrate.ts';
import { env } from '#lib/env.ts';
import { createLogger } from '#lib/logger.ts';

await runMigrations();

// Imported dynamically so the migrations run before the app opens its pool.
const { createPublicApp, listenForAgents } = await import('#app.ts');

if (env.AGENT_SOCKET) {
  listenForAgents(env.AGENT_SOCKET);
}

const { server } = createPublicApp().listen({ port: env.PORT, hostname: '0.0.0.0' });

createLogger('api').info(`listening on ${server!.url.origin}`);
