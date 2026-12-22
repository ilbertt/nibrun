import { expect, test } from 'bun:test';
import { BadRequestError, UnauthorizedError } from '#lib/errors.ts';
import { PolarWebhook } from '#lib/polar/webhook.ts';
import { sandbox, signedHeaders } from '#tests/support/polar.ts';

const verifier = new PolarWebhook(sandbox.webhookSecret);
const body = '{ "type": "subscription.updated", "data": {"name":"José"} }\n';

function request(input: { headers: Record<string, string>; body: string }) {
  return new Request('https://example.test/', { method: 'POST', ...input });
}

test('verification binds the exact UTF-8 bytes and delivery ID before parsing', async () => {
  const headers = signedHeaders({ body });
  expect(await verifier.verify(request({ body, headers }))).toMatchObject({
    id: headers['webhook-id'],
    event: { type: 'subscription.updated', data: { name: 'José' } },
  });
  for (const invalid of [
    { headers, body: body.trim() },
    { headers: { ...headers, 'webhook-id': 'another' }, body },
    { headers: signedHeaders({ body, timestamp: new Date(0) }), body },
    { headers: {}, body: 'not JSON' },
  ]) {
    await expect(verifier.verify(request(invalid))).rejects.toBeInstanceOf(UnauthorizedError);
  }
});

test('only authenticated deliveries may be ignored as unknown event types', async () => {
  const future = '{"type":"new.event","data":{}}';
  const headers = signedHeaders({ body: future });
  expect(await verifier.verify(request({ body: future, headers }))).toBeNull();
  await expect(verifier.verify(request({ body: `${future} `, headers }))).rejects.toBeInstanceOf(
    UnauthorizedError,
  );
});

test('a valid signature alone cannot admit malformed events', async () => {
  const malformed = '{}';
  await expect(
    verifier.verify(
      request({
        body: malformed,
        headers: signedHeaders({ body: malformed }),
      }),
    ),
  ).rejects.toBeInstanceOf(BadRequestError);
});
