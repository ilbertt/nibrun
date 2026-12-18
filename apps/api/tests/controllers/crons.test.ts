import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import {
  AGENT_ROUTES,
  AgentSessionSchema,
  CronQueryResponseSchema,
  PROTOCOL_VERSION,
  parseMessage,
} from '@repo/protocol';
import { StatusMap } from 'elysia';
import { shortenPoll, useAgentListener } from '#tests/controllers/support/agent.ts';
import { ORIGIN, send } from '#tests/controllers/support/api.ts';
import { stubHostRegistration } from '#tests/controllers/support/hosts.ts';
import { CRON_DEPLOYMENT, CRON_LISTING } from '#tests/support/crons.ts';

const { postAgentRequest } = useAgentListener();

beforeEach(stubHostRegistration);
afterEach(() => mock.restore());

async function session() {
  const response = await postAgentRequest({
    route: AGENT_ROUTES.session,
    body: {
      hostId: 'cron-agent-origin',
      versions: { agent: 'a', guestImage: 'b', zerofs: 'c', firecracker: 'd' },
      capacity: { vcpuCount: 2, memoryMib: 4096, cacheBytes: 100 },
    },
  });
  return parseMessage({ schema: AgentSessionSchema, value: await response.json() });
}

describe('cron listing routes', () => {
  test('the public listing route requires authentication', async () => {
    const response = await send({
      url: `${ORIGIN}/api/apps/${CRON_DEPLOYMENT.appId}/deployments/${CRON_DEPLOYMENT.deploymentId}/crons`,
    });
    expect(response.status).toBe(StatusMap.Unauthorized);
  });

  test.each([undefined, 'not-a-session'])('a poll rejects session %s', async (sessionToken) => {
    const response = await postAgentRequest({
      route: AGENT_ROUTES.cronQuery,
      body: { servedDeployments: [CRON_DEPLOYMENT] },
      sessionToken,
    });
    expect(response.status).toBe(StatusMap.Unauthorized);
  });

  test('an unknown session cannot answer a query', async () => {
    const response = await postAgentRequest({
      route: AGENT_ROUTES.cronQueryResult,
      sessionToken: 'not-a-session',
      body: { queryId: 'q-1', outcome: { status: 'listed', listing: CRON_LISTING } },
    });
    expect(response.status).toBe(StatusMap.Unauthorized);
  });

  test('a poll rejects protocol version skew', async () => {
    const response = await postAgentRequest({
      route: AGENT_ROUTES.cronQuery,
      protocolVersion: PROTOCOL_VERSION + 1,
      body: { servedDeployments: [] },
    });
    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  test('deployment identity is required before a query is collected', async () => {
    const response = await postAgentRequest({
      route: AGENT_ROUTES.cronQuery,
      body: { servedDeployments: [{ appId: CRON_DEPLOYMENT.appId }] },
    });
    expect(response.status).toBe(StatusMap['Bad Request']);
  });

  test('an idle host receives none when the poll expires', async () => {
    const { sessionToken } = await session();
    shortenPoll(0);
    const response = await postAgentRequest({
      route: AGENT_ROUTES.cronQuery,
      body: { servedDeployments: [CRON_DEPLOYMENT] },
      sessionToken,
    });
    expect(response.status).toBe(StatusMap.OK);
    expect(parseMessage({ schema: CronQueryResponseSchema, value: await response.json() })).toEqual(
      { result: 'none' },
    );
  });

  test('disconnecting the agent releases its pending poll', async () => {
    const { sessionToken } = await session();
    const { CronsServicePlugin } = await import('#services/plugins.ts');
    const { cronsService } = CronsServicePlugin.decorator;
    const pendingQuery = cronsService.pendingQuery.bind(cronsService);
    const started = Promise.withResolvers<{ poll: ReturnType<typeof pendingQuery> }>();
    spyOn(cronsService, 'pendingQuery').mockImplementationOnce((input) => {
      const poll = pendingQuery(input);
      started.resolve({ poll });
      return poll;
    });

    const client = new AbortController();
    const response = postAgentRequest({
      route: AGENT_ROUTES.cronQuery,
      body: { servedDeployments: [CRON_DEPLOYMENT] },
      sessionToken,
      signal: client.signal,
    });
    const { poll } = await started.promise;
    client.abort();
    await expect(response).rejects.toHaveProperty('name', 'AbortError');
    await expect(poll).resolves.toBeUndefined();
  });

  test('a late result from a valid host receives an empty acknowledgement', async () => {
    const { sessionToken } = await session();
    const response = await postAgentRequest({
      route: AGENT_ROUTES.cronQueryResult,
      sessionToken,
      body: { queryId: 'q-1', outcome: { status: 'listed', listing: CRON_LISTING } },
    });
    expect(response.status).toBe(StatusMap['No Content']);
    expect(await response.text()).toBe('');
  });
});
