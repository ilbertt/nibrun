import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { WWW_SITE } from '@repo/global-constants';

const siteDirectory = join(import.meta.dirname, '..');
const clientDirectory = join(siteDirectory, 'dist', 'client');
const staticLastModified = gitContentDate();
const urls = new Map<string, string>();

function gitContentDate(): string {
  const date = execFileSync(
    'git',
    [
      'log',
      '-1',
      '--format=%cs',
      '--',
      'src',
      'public',
      '../../packages/deploy-link/src',
      '../../packages/deploy-link/content',
      '../../packages/global-constants/src',
    ],
    { cwd: siteDirectory, encoding: 'utf8' },
  ).trim();
  return sitemapDate({ date, source: 'website Git history' });
}

function sitemapDate({ date, source }: { date: string | null; source: string }): string {
  if (date === null || new Date(date).toJSON()?.slice(0, 10) !== date) {
    throw new Error(`${source} must provide a sitemap date in YYYY-MM-DD format`);
  }
  return date;
}

for await (const path of new Bun.Glob('**/index.html').scan(clientDirectory)) {
  const html = await Bun.file(join(clientDirectory, path)).text();
  const canonicals: string[] = [];
  let publishedAt: string | null = null;
  let noindex = false;
  await new HTMLRewriter()
    .on('head link[rel="canonical"]', {
      element(element) {
        const href = element.getAttribute('href');
        if (href !== null) {
          canonicals.push(href);
        }
      },
    })
    .on('head meta[name="robots" i], head meta[name="googlebot" i]', {
      element(element) {
        const content = element.getAttribute('content');
        if (content !== null && /(?:^|[\s,])(?:noindex|none)(?:$|[\s,])/i.test(content)) {
          noindex = true;
        }
      },
    })
    .on('head meta[property="article:published_time"]', {
      element(element) {
        publishedAt = element.getAttribute('content');
      },
    })
    .transform(new Response(html))
    .text();

  if (noindex) {
    throw new Error(`${path} is prerendered for the sitemap but tells crawlers not to index it`);
  }

  const expectedPath = path === 'index.html' ? '/' : `/${path.slice(0, -'/index.html'.length)}`;
  const expectedUrl = `${WWW_SITE.url}${expectedPath}`;
  if (canonicals.length !== 1 || canonicals[0] !== expectedUrl) {
    throw new Error(`${path} must declare exactly one canonical: ${expectedUrl}`);
  }
  const lastModified = expectedPath.startsWith('/blog/')
    ? sitemapDate({ date: publishedAt, source: path })
    : staticLastModified;
  urls.set(expectedUrl, lastModified);
}

if (!urls.has(`${WWW_SITE.url}/`)) {
  throw new Error('The homepage must be prerendered before generating the sitemap');
}

const entries = [...urls]
  .map(([url, date]) => `  <url><loc>${Bun.escapeHTML(url)}</loc><lastmod>${date}</lastmod></url>`)
  .sort()
  .join('\n');
await Bun.write(
  join(clientDirectory, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`,
);
console.info(`Generated sitemap for ${urls.size} canonical pages`);
