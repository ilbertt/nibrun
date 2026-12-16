import { expect, test } from 'bun:test';
import { mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AGENT_API_PREFIX, AGENT_ROUTES } from '@repo/protocol';
import { StatusMap } from 'elysia';
import { RoutePrefix } from '#lib/routes/prefixes.ts';
import {
  apps,
  internalApi,
  ORIGIN,
  routesUnder,
  sendRequest,
} from '#tests/controllers/support/api.ts';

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
  const rejected = await internalApi.handle(new Request(url, init));
  expect(rejected.status).toBe(StatusMap['Bad Request']);
});

test('the agent listener has no public routes or dashboard fallback', async () => {
  for (const path of ['/', '/api/health', RoutePrefix.Mcp]) {
    const response = await internalApi.handle(new Request(`${ORIGIN}${path}`));
    expect(response.status).toBe(StatusMap['Not Found']);
  }
});

test('the agent listener recovers a socket left behind after a crash', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'agent-'));
  const unix = join(directory, 'api.sock');
  try {
    const original = join(directory, 'old.sock');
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
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('the agent listener refuses to replace an ordinary file', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'agent-'));
  const unix = join(directory, 'api.sock');
  try {
    await Bun.write(unix, 'keep');
    expect(() => apps.listenForAgents(unix)).toThrow();
    expect(await Bun.file(unix).text()).toBe('keep');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
