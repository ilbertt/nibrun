import { expect, test } from 'bun:test';
import { StatusMap } from 'elysia';
import { AssetsService } from '#services/assets.service.ts';

const HTML =
  '<!doctype html><html><head><title>Dashboard</title><meta name="robots" content="noindex, follow"></head><body><div id="app"></div></body></html>';
const assets = new Map([['/index.html', new Blob([HTML], { type: 'text/html' })]]);
const service = new AssetsService({
  list() {
    return assets;
  },
});

test('dashboard navigation still receives the HTML fallback', async () => {
  const response = service.fallback(
    new Request('http://localhost/apps/example', {
      headers: { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
    }),
  );
  expect(response?.status).toBe(StatusMap.OK);
  expect(response?.headers.get('x-robots-tag')).toBe('noindex');
  expect(await response?.text()).toBe(HTML);
});

test('only the clean deploy URL can be indexed, even without an HTML Accept header', async () => {
  const response = service.fallback(new Request('http://localhost/deploy'));
  expect(response?.status).toBe(StatusMap.OK);
  expect(response?.headers.has('x-robots-tag')).toBe(false);
  const html = await response?.text();
  expect(html).toContain('<link rel="canonical" href="https://app.nibrun.com/deploy">');
  expect(html).toContain('<div id="app"></div>');
  expect(html).not.toContain('name="robots"');
});

test.each(['/deploy?image=example', '/deploy/', '/login', '/device', '/consent'])(
  'keeps %s out of search without changing the app shell',
  async (path) => {
    const response = service.fallback(
      new Request(`http://localhost${path}`, { headers: { accept: 'text/html' } }),
    );
    expect(response?.headers.get('x-robots-tag')).toBe('noindex');
    expect(await response?.text()).toBe(HTML);
  },
);

test('discovery files advertise the public deploy URL and keep noindex readable elsewhere', async () => {
  const responses = service.routes();
  for (const path of ['/', '/index.html']) {
    expect(responses.get(path)?.headers.get('x-robots-tag')).toBe('noindex');
  }
  const robots = responses.get('/robots.txt');
  expect(robots?.headers.get('content-type')).toStartWith('text/plain');
  expect(await robots?.text()).toMatch(
    /^User-agent: \*\nAllow: \/\n\nSitemap: https:\/\/app\.nibrun\.com\/sitemap\.xml\n$/,
  );
  const sitemap = responses.get('/sitemap.xml');
  expect(sitemap?.headers.get('content-type')).toStartWith('application/xml');
  expect((await sitemap?.text())?.match(/<loc>[^<]+<\/loc>/g)).toEqual([
    '<loc>https://app.nibrun.com/deploy</loc>',
  ]);
});

test('unsupported database probes do not receive dashboard HTML', () => {
  for (const accept of [undefined, '*/*', 'application/json']) {
    const headers = new Headers({ authorization: 'Bearer existing-session' });
    if (accept) {
      headers.set('accept', accept);
    }
    expect(service.fallback(new Request('http://localhost/v1/jobs', { headers }))).toBeNull();
  }
});

test('non-navigation requests and missing assets do not receive dashboard HTML', () => {
  for (const input of [
    { method: 'POST', path: '/apps/example' },
    { method: 'OPTIONS', path: '/apps/example' },
    { method: 'GET', path: '/missing.js' },
  ]) {
    expect(
      service.fallback(
        new Request(`http://localhost${input.path}`, {
          method: input.method,
          headers: { accept: 'text/html' },
        }),
      ),
    ).toBeNull();
  }
});

test('HEAD dashboard navigation remains eligible for the HTML fallback', () => {
  expect(
    service.fallback(
      new Request('http://localhost/apps/example', {
        method: 'HEAD',
        headers: { accept: 'text/html' },
      }),
    )?.status,
  ).toBe(StatusMap.OK);
});

test('only installed dashboard stylesheets are linked from the public MCP page', async () => {
  const index = new Blob([
    '<link rel="modulepreload" href="/assets/dashboard.js">',
    '<link rel="stylesheet" href="/assets/dashboard.css">',
    '<link rel="stylesheet" href="/assets/missing.css">',
    '<link rel="stylesheet" href="https://example.test/other.css">',
  ]);
  const dashboard = new AssetsService({
    list() {
      return new Map([
        ['/index.html', index],
        ['/assets/dashboard.js', new Blob()],
        ['/assets/dashboard.css', new Blob()],
      ]);
    },
  });
  expect(await dashboard.dashboardStylesheets()).toEqual(['/assets/dashboard.css']);
});
