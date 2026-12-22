import { spyOn } from 'bun:test';
import { createPolarClient } from '#lib/polar/client.ts';
import { sandbox } from '#tests/support/polar.ts';

export function mockPolar(send: (request: Request) => Promise<Response>) {
  function intercept(...[input, init]: Parameters<typeof fetch>) {
    if (typeof input !== 'string') {
      throw new Error('Expected the SDK to supply an absolute URL.');
    }
    return send(new Request(input, init));
  }
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
  return createPolarClient(sandbox);
}
