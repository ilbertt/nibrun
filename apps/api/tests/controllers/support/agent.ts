import {
  AGENT_API_PREFIX,
  type AGENT_ROUTES,
  PROTOCOL_VERSION,
  PROTOCOL_VERSION_HEADER,
} from '@repo/protocol';
import { internalApi, ORIGIN } from '#tests/controllers/support/api.ts';

export function postAgentRequest({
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
  return internalApi.handle(
    new Request(`${ORIGIN}${AGENT_API_PREFIX}${route}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [PROTOCOL_VERSION_HEADER]: String(protocolVersion),
        ...(sessionToken && { authorization: `Bearer ${sessionToken}` }),
      },
      body: JSON.stringify(body),
      signal,
    }),
  );
}
