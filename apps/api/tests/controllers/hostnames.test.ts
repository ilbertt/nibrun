import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { CUSTOM_DOMAIN_LIMIT_REACHED_CODE } from '@repo/api-constants';
import { StatusMap } from 'elysia';
import { CustomDomainLimitReachedError } from '#lib/app-quota.ts';
import { registeredAccount } from '#tests/controllers/support/accounts.ts';
import { ORIGIN, sendJson } from '#tests/controllers/support/api.ts';

const { HostnamesServicePlugin } = await import('#services/plugins.ts');

afterEach(() => {
  mock.restore();
});

test('a full custom-domain quota returns a distinguishable forbidden response', async () => {
  const { cookie } = await registeredAccount();
  const refusal = new CustomDomainLimitReachedError();
  spyOn(HostnamesServicePlugin.decorator.hostnamesService, 'add').mockRejectedValue(refusal);
  const response = await sendJson({
    method: 'POST',
    url: `${ORIGIN}/api/apps/app-1/hostnames`,
    headers: { cookie },
    body: { hostname: 'app.example.dev' },
  });
  expect(response.status).toBe(StatusMap.Forbidden);
  const body = await response.json();
  expect(body).toEqual({
    error: 'This app has reached its custom domain limit.',
    code: CUSTOM_DOMAIN_LIMIT_REACHED_CODE,
  });
  expect(JSON.stringify(body)).not.toContain('paid-request');
  expect(JSON.stringify(body)).not.toContain('Request a higher limit');
});
