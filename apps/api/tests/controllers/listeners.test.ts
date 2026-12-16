import { expect, test } from 'bun:test';
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { AGENT_API_PREFIX, AGENT_ROUTES } from '@repo/protocol';
import { StatusMap } from 'elysia';
import { RoutePrefix } from '#lib/routes/prefixes.ts';
import { agentSocketDirectory, useAgentListener } from '#tests/controllers/support/agent.ts';
import { apps, ORIGIN, routesUnder, sendRequest } from '#tests/controllers/support/api.ts';

const { unix } = useAgentListener();

test('the public router has no internal handlers', () => {
  expect(routesUnder(RoutePrefix.Internal)).toEqual([]);
});

test.each(Object.values(AGENT_ROUTES))('only the agent listener handles POST %s', async (route) => {
  const url = `${ORIGIN}${AGENT_API_PREFIX}${route}`;
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  };
  const response = await sendRequest(new Request(url, init));
  expect(response.status).toBe(StatusMap['Not Found']);

  // Missing protocol headers must reach validation without opening a session.
  const rejected = await fetch(url, { unix, ...init });
  expect(rejected.status).toBe(StatusMap['Bad Request']);
});

test('the agent listener has no public routes or dashboard fallback', async () => {
  for (const path of ['/', '/api/health', RoutePrefix.Mcp]) {
    const response = await fetch(`${ORIGIN}${path}`, { unix });
    expect(response.status).toBe(StatusMap['Not Found']);
  }
});

test('the agent listener recovers a socket left behind after a crash', async () => {
  using directory = agentSocketDirectory();
  const unix = join(directory.path, 'api.sock');
  const original = join(directory.path, 'old.sock');
  const previous = Bun.serve({ unix: original, fetch: () => new Response() });
  renameSync(original, unix);
  await previous.stop();

  const listener = apps.listenForAgents(unix);
  try {
    const response = await fetch(`${ORIGIN}${AGENT_API_PREFIX}${AGENT_ROUTES.desiredState}`, {
      unix,
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(response.status).toBe(StatusMap['Bad Request']);
  } finally {
    await listener.stop();
  }
});

test('the agent listener refuses to replace an ordinary file', async () => {
  using directory = agentSocketDirectory();
  const unix = join(directory.path, 'api.sock');
  await Bun.write(unix, 'keep');
  expect(() => apps.listenForAgents(unix)).toThrow();
  expect(await Bun.file(unix).text()).toBe('keep');
});
