import { afterEach, expect, mock, test } from 'bun:test';
import { BadGatewayError } from '#lib/errors.ts';
import { PolarRepository } from '#repositories/polar.repository.ts';
import { mockPolar } from '#tests/support/polar-http.ts';

afterEach(() => {
  mock.restore();
});

test('malformed provider pages cannot be interpreted as an empty or usable subscription list', async () => {
  for (const page of [
    { items: [], pagination: {} },
    { items: [{ id: 'private' }], pagination: { max_page: 1 } },
  ]) {
    const repository = new PolarRepository(mockPolar(() => Promise.resolve(Response.json(page))));
    await expect(repository.subscriptions(null).next()).rejects.toBeInstanceOf(BadGatewayError);
  }
});
