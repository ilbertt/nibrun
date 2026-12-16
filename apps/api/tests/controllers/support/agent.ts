import { afterAll, spyOn } from 'bun:test';
import { existsSync, mkdtempDisposableSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AGENT_API_PREFIX,
  type AGENT_ROUTES,
  PROTOCOL_VERSION,
  PROTOCOL_VERSION_HEADER,
} from '@repo/protocol';
import { apps, ORIGIN } from '#tests/controllers/support/api.ts';

export function agentSocketDirectory() {
  const parent = process.platform === 'linux' && existsSync('/dev/shm') ? '/dev/shm' : tmpdir();
  return mkdtempDisposableSync(join(parent, 'agent-'));
}

export function useAgentListener() {
  const directory = agentSocketDirectory();
  const unix = join(directory.path, 'api.sock');
  const listener = apps.listenForAgents(unix);
  afterAll(async () => {
    try {
      await listener.stop(true);
    } finally {
      directory.remove();
    }
  });

  function postAgentRequest({
    route,
    body,
    sessionToken,
    protocolVersion = PROTOCOL_VERSION,
    signal,
  }: {
    route: (typeof AGENT_ROUTES)[keyof typeof AGENT_ROUTES];
    body: unknown;
    sessionToken?: string;
    protocolVersion?: number;
    signal?: AbortSignal;
  }) {
    return fetch(`${ORIGIN}${AGENT_API_PREFIX}${route}`, {
      unix,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [PROTOCOL_VERSION_HEADER]: String(protocolVersion),
        ...(sessionToken && { authorization: `Bearer ${sessionToken}` }),
      },
      body: JSON.stringify(body),
      signal,
    });
  }

  return { unix, postAgentRequest };
}

export function shortenPoll(ms: number) {
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  spyOn(AbortSignal, 'timeout').mockImplementationOnce(() => timeout(ms));
}
