import type { Static, TSchema } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import { BadGatewayError } from '#lib/errors.ts';
import { type PolarConfig, polarOrigin } from '#lib/polar/config.ts';

const REQUEST_TIMEOUT_MS = 5_000;

type PolarRequest<Schema extends TSchema> = {
  path: string;
  response: Schema;
  query?: URLSearchParams;
  body?: Record<string, unknown>;
};

export class PolarClient {
  private readonly origin: string;
  private readonly token: string;
  private readonly send: (request: Request) => Promise<Response>;

  constructor({
    config,
    send = (request) => fetch(request),
  }: {
    config: PolarConfig;
    send?: (request: Request) => Promise<Response>;
  }) {
    this.origin = polarOrigin(config);
    this.token = config.accessToken;
    this.send = send;
  }

  async request<Schema extends TSchema>({
    path,
    response,
    query,
    body,
  }: PolarRequest<Schema>): Promise<Static<Schema>> {
    const url = new URL(this.origin);
    url.pathname = `/v1/${path}`;
    url.search = query?.toString() ?? '';
    try {
      const result = await this.send(
        new Request(url.href, {
          method: body ? 'POST' : 'GET',
          headers: {
            Authorization: `Bearer ${this.token}`,
            'Content-Type': 'application/json',
            'Polar-Version': '2026-10',
          },
          body: JSON.stringify(body),
          redirect: 'error',
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        }),
      );
      if (result.ok) {
        const data: unknown = await result.json();
        if (Value.Check(response, data)) {
          return data;
        }
      } else {
        await result.body?.cancel();
      }
    } catch {
      // Transport failures may include credentials, customer details or temporary session URLs.
      throw new BadGatewayError('Polar request failed.');
    }
    throw new BadGatewayError('Unexpected Polar response.');
  }
}
