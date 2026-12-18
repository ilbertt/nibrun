import { DASHBOARD_DEPLOY_PATH, DASHBOARD_SITE, WWW_SITE } from '@repo/global-constants';

const DEPLOY_URL = `${DASHBOARD_SITE.url}${DASHBOARD_DEPLOY_PATH}`;
const SITEMAP_PATH = '/sitemap.xml';

export function dashboardSearchAssets(): ReadonlyMap<string, Blob> {
  // Crawlers must be able to read noindex on the dashboard and fetch the deploy page's resources.
  return new Map([
    [
      '/robots.txt',
      new Blob([`User-agent: *\nAllow: /\n\nSitemap: ${DASHBOARD_SITE.url}${SITEMAP_PATH}\n`], {
        type: 'text/plain; charset=utf-8',
      }),
    ],
    [
      SITEMAP_PATH,
      new Blob(
        [
          `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${DEPLOY_URL}</loc></url>
</urlset>
`,
        ],
        { type: 'application/xml; charset=utf-8' },
      ),
    ],
  ]);
}

export function indexableDeployPage(response: Response): Response {
  return new HTMLRewriter()
    .on('head meta[name="robots"]', {
      element(tag) {
        tag.remove();
      },
    })
    .on('head title', {
      element(tag) {
        tag.setInnerContent(DASHBOARD_SITE.title);
      },
    })
    .on('head', {
      element(head) {
        head.append(
          `<link rel="canonical" href="${DEPLOY_URL}"><meta property="og:url" content="${DEPLOY_URL}">`,
          { html: true },
        );
      },
    })
    .on('body', {
      element(body) {
        body.append(
          `<noscript>
  <main>
    <h1>${Bun.escapeHTML(DASHBOARD_SITE.title)}</h1>
    <p>${Bun.escapeHTML(DASHBOARD_SITE.description)}</p>
    <p>Enable JavaScript to use the deploy form, or <a href="${WWW_SITE.url}/apps">browse deployable apps</a>.</p>
  </main>
</noscript>`,
          { html: true },
        );
      },
    })
    .transform(response);
}
