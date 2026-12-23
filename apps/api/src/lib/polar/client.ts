import { createPolarCore } from '@polar-sh/sdk/2026-10';
import { BadGatewayError } from '#lib/errors.ts';
import type { PolarConfig } from '#lib/polar/config.ts';

const REQUEST_TIMEOUT_SECONDS = 5;

export function createPolarClient({ accessToken, server }: PolarConfig) {
  const client = createPolarCore({
    accessToken,
    environment: server,
    timeout: REQUEST_TIMEOUT_SECONDS,
  });
  // The SDK exposes no redirect option. Never forward a billing request to another URL.
  const send = client.sendRequest.bind(client);
  client.sendRequest = (...[[url, init], options]) =>
    send([url, { ...init, redirect: 'error' }], options);
  return client;
}

export async function polarRequest<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch {
    // SDK error messages can include the provider's raw response.
    throw new BadGatewayError('Polar request failed.');
  }
}
