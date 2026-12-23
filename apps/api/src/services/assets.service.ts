import { extname } from 'node:path';
import { DASHBOARD_DEPLOY_PATH } from '@repo/global-constants';
import { dashboardSearchAssets, indexableDeployPage } from '#lib/dashboard-search.ts';
import { RoutePrefix } from '#lib/routes/prefixes.ts';
import type { AssetsRepository } from '#repositories/assets.repository.ts';
import { Service } from '#services/service.ts';

type AssetsRepositoryContract = Pick<AssetsRepository, 'list'>;

const INDEX_HTML_PATH = '/index.html';
// Vite content-hashes the filenames in this folder, so they never change.
const IMMUTABLE_PATH_PREFIX = '/assets/';
const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const REVALIDATE_CACHE_CONTROL = 'no-cache';

export class AssetsService extends Service {
  private readonly assetsRepo: AssetsRepositoryContract;

  constructor(assetsRepo: AssetsRepositoryContract) {
    super();
    this.assetsRepo = assetsRepo;
  }

  routes(): Map<string, Response> {
    const assets = this.assetsRepo.list();
    const routes = new Map<string, Response>();

    for (const [path, asset] of assets) {
      routes.set(path, this.respond({ asset, path }));
    }

    const indexHtml = assets.get(INDEX_HTML_PATH);
    if (indexHtml) {
      routes.set(RoutePrefix.Root, this.respond({ asset: indexHtml, path: INDEX_HTML_PATH }));
      for (const [path, asset] of dashboardSearchAssets()) {
        routes.set(path, this.respond({ asset, path }));
      }
    }

    this.logger.info(`Serving ${routes.size} dashboard routes`);
    return routes;
  }

  async dashboardStylesheets(): Promise<string[]> {
    const assets = this.assetsRepo.list();
    const index = assets.get(INDEX_HTML_PATH);
    if (!index) {
      return [];
    }

    const stylesheets: string[] = [];
    await new HTMLRewriter()
      .on('link[rel="stylesheet"][href]', {
        element(link) {
          const href = link.getAttribute('href');
          if (href?.startsWith(IMMUTABLE_PATH_PREFIX) && assets.has(href)) {
            stylesheets.push(href);
          }
        },
      })
      .transform(new Response(index))
      .text();
    return stylesheets;
  }

  fallback(request: Request): Response | null {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return null;
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const publicDeploy = path === DASHBOARD_DEPLOY_PATH && url.search === '';
    const acceptsHtml = request.headers.get('accept')?.includes('text/html') ?? false;
    if (!publicDeploy && (!acceptsHtml || extname(path) !== '')) {
      return null;
    }

    const indexHtml = this.assetsRepo.list().get(INDEX_HTML_PATH);
    if (!indexHtml) {
      return null;
    }
    if (publicDeploy) {
      const response = new Response(request.method === 'HEAD' ? null : indexHtml, {
        headers: { 'cache-control': REVALIDATE_CACHE_CONTROL, 'content-type': indexHtml.type },
      });
      return request.method === 'HEAD' ? response : indexableDeployPage(response);
    }
    const response = this.respond({ asset: indexHtml, path: INDEX_HTML_PATH });
    response.headers.set('vary', 'Accept');
    return response;
  }

  private respond({ asset, path }: { asset: Blob; path: string }): Response {
    const cacheControl = path.startsWith(IMMUTABLE_PATH_PREFIX)
      ? IMMUTABLE_CACHE_CONTROL
      : REVALIDATE_CACHE_CONTROL;

    const headers = new Headers({ 'Cache-Control': cacheControl });
    if (path === INDEX_HTML_PATH) {
      headers.set('X-Robots-Tag', 'noindex');
    }
    return new Response(asset, { headers });
  }
}
