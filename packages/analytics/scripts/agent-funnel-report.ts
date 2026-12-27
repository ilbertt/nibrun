import { SQL } from 'bun';
import {
  AGENT_FUNNEL_BINDING,
  AGENT_FUNNEL_CLICK,
  AGENT_FUNNEL_WINDOW_MINUTES,
} from '#agent-funnel-events.ts';
import {
  type AccountOutcome,
  type AgentBinding,
  type AgentClick,
  type McpAppOutcome,
  summarizeAgentFunnels,
} from '#agent-funnel-report.ts';
import { UMAMI_WEBSITE_ID } from '#config.ts';

type Observation = { readonly from: Date; readonly until: Date };
type BrowserRow = AgentClick & {
  readonly eventName: typeof AGENT_FUNNEL_CLICK | typeof AGENT_FUNNEL_BINDING;
  readonly ownerId: string | null;
};

async function browserEvidence({ db, from, until }: Observation & { db: SQL }) {
  const rows = await db.begin('READ ONLY', async (tx) => {
    return await tx<BrowserRow[]>`
      SELECT e.event_name AS "eventName", e.created_at AS at, s.distinct_id AS "browserId",
             click.string_value AS "clickId", binding.string_value AS "ownerId"
      FROM public.website_event e
      JOIN public.session s ON s.website_id = e.website_id AND s.session_id = e.session_id
      JOIN public.event_data click ON click.website_id = e.website_id
        AND click.website_event_id = e.event_id AND click.data_key = 'click_id'
      LEFT JOIN public.event_data binding ON binding.website_id = e.website_id
        AND binding.website_event_id = e.event_id AND binding.data_key = 'account_id'
        AND e.event_name = ${AGENT_FUNNEL_BINDING}
      WHERE e.website_id = ${UMAMI_WEBSITE_ID} AND e.created_at >= ${from} AND e.created_at < ${until}
        AND click.string_value IS NOT NULL AND (
          (e.event_name = ${AGENT_FUNNEL_CLICK} AND e.url_path = '/www/')
          OR (e.event_name = ${AGENT_FUNNEL_BINDING} AND e.url_path LIKE '/dashboard/%')
        )
    `;
  });

  const clicks: AgentClick[] = [];
  const bindings: AgentBinding[] = [];
  for (const row of rows) {
    if (row.eventName === AGENT_FUNNEL_CLICK) {
      clicks.push(row);
    } else if (row.ownerId) {
      bindings.push({ ...row, ownerId: row.ownerId });
    }
  }
  return { clicks, bindings };
}

function committedOutcomes({ db, from, until }: Observation & { db: SQL }) {
  return db.begin('ISOLATION LEVEL REPEATABLE READ READ ONLY', async (tx) => {
    const accounts = await tx<AccountOutcome[]>`
      SELECT id AS "ownerId", "createdAt" AS at FROM auth."user"
      WHERE "isAnonymous" IS NOT TRUE AND "createdAt" >= ${from} AND "createdAt" < ${until}
    `;
    const deploymentHistory = await tx<
      Array<{ ownerId: string; at: Date | null; incomplete: boolean }>
    >`
      SELECT u.id AS "ownerId",
             min(app_first.at) FILTER (WHERE app_first.at >= u."createdAt" AND app_first.at < ${until}) AS at,
             bool_or(app_first.incomplete) AS incomplete
      FROM auth."user" u
      JOIN nibrun.apps a ON a.owner_id = u.id
      CROSS JOIN LATERAL (
        SELECT min(d.activated_at) AS at,
               EXISTS (
                 SELECT 1 FROM nibrun.operations op
                 WHERE op.app_id = a.id AND op.deployment_id IS NOT NULL AND op.created_at < ${until}
                   AND NOT EXISTS (SELECT 1 FROM nibrun.deployments missing WHERE missing.id = op.deployment_id)
               ) AS incomplete
        FROM nibrun.deployments d
        WHERE d.app_id = a.id AND d.activated_at IS NOT NULL
      ) app_first
      WHERE u."isAnonymous" IS NOT TRUE AND u."createdAt" >= ${from} AND u."createdAt" < ${until}
      GROUP BY u.id
    `;
    const deployments: AccountOutcome[] = [];
    let accountsWithIncompleteHistory = 0;
    for (const { ownerId, at, incomplete } of deploymentHistory) {
      if (incomplete) {
        accountsWithIncompleteHistory += 1;
      } else if (at) {
        deployments.push({ ownerId, at });
      }
    }
    const mcpApps = await tx<McpAppOutcome[]>`
      SELECT DISTINCT ON (op.app_id)
        op.app_id AS "appId", app.owner_id AS "ownerId", op.created_at AS at
      FROM nibrun.operations op
      JOIN nibrun.apps app ON app.id = op.app_id
      WHERE op.action = 'app.created' AND op.client = 'mcp'
        AND op.created_at >= ${from} AND op.created_at < ${until}
      ORDER BY op.app_id, op.created_at, op.id
    `;
    return { accounts, deployments, mcpApps, accountsWithIncompleteHistory };
  });
}

function observationFromArguments(): Observation {
  const [, , start, end] = Bun.argv;
  const from = new Date(start ?? '');
  const until = new Date(end ?? '');
  if (!start?.endsWith('Z') || !end?.endsWith('Z') || !(from < until)) {
    throw new TypeError('Provide an ordered UTC rollout timestamp and observation cutoff.');
  }
  return { from, until };
}

async function main(): Promise<void> {
  const observation = observationFromArguments();
  const umamiUrl = process.env.AGENT_FUNNEL_UMAMI_READ_URL;
  const apiUrl = process.env.AGENT_FUNNEL_API_READ_URL;
  if (!umamiUrl || !apiUrl) {
    throw new TypeError('Provide both AGENT_FUNNEL database read URLs.');
  }
  await using umami = new SQL(umamiUrl);
  await using api = new SQL(apiUrl);
  const [browser, outcomes] = await Promise.all([
    browserEvidence({ db: umami, ...observation }),
    committedOutcomes({ db: api, ...observation }),
  ]);
  console.log(
    JSON.stringify({
      ...observation,
      windowMinutes: AGENT_FUNNEL_WINDOW_MINUTES,
      accountsWithIncompleteHistory: outcomes.accountsWithIncompleteHistory,
      ...summarizeAgentFunnels({ ...browser, ...outcomes }),
    }),
  );
}

await main();
