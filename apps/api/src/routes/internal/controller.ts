import { Elysia } from 'elysia';
import { RoutePrefix } from '#lib/routes/prefixes.ts';
import { AgentCronQueryController } from '#routes/internal/agent/cron-query/controller.ts';
import { AgentCronQueryResultController } from '#routes/internal/agent/cron-query-result/controller.ts';
import { AgentDesiredStateController } from '#routes/internal/agent/desired-state/controller.ts';
import { AgentFilesystemQueryController } from '#routes/internal/agent/filesystem-query/controller.ts';
import { AgentFilesystemQueryResultController } from '#routes/internal/agent/filesystem-query-result/controller.ts';
import { AgentReportedStateController } from '#routes/internal/agent/reported-state/controller.ts';
import { AgentSessionController } from '#routes/internal/agent/session/controller.ts';
import { AgentSqliteQueryController } from '#routes/internal/agent/sqlite-query/controller.ts';
import { AgentSqliteQueryResultController } from '#routes/internal/agent/sqlite-query-result/controller.ts';
import { MetricsController } from '#routes/internal/metrics/controller.ts';

export const InternalController = new Elysia({ prefix: RoutePrefix.Internal })
  .use(MetricsController)
  .use(AgentSessionController)
  .use(AgentDesiredStateController)
  .use(AgentReportedStateController)
  .use(AgentFilesystemQueryController)
  .use(AgentFilesystemQueryResultController)
  .use(AgentCronQueryController)
  .use(AgentCronQueryResultController)
  .use(AgentSqliteQueryController)
  .use(AgentSqliteQueryResultController);
