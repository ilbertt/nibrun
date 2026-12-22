import { Elysia } from 'elysia';
import { sqliteMetrics } from '#lib/sqlite/metrics.ts';

export const MetricsController = new Elysia().get('/metrics', async function metrics() {
  return new Response(await sqliteMetrics.metrics(), {
    headers: { 'content-type': sqliteMetrics.contentType },
  });
});
