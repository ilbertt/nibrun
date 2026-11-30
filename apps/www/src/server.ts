import {
  AI_CATALOG_HEADERS,
  AI_CATALOG_PATH,
  aiCatalog,
  DASHBOARD_SITE,
} from '@repo/global-constants';
import { createStartHandler, defaultStreamHandler } from '@tanstack/react-start/server';
import { deployRedirect } from '#lib/deploy-redirect.ts';
import { markdownResponse } from '#lib/markdown-response.ts';

const startFetch = createStartHandler(defaultStreamHandler);

export default {
  fetch(request) {
    if (request.method === 'GET' && new URL(request.url).pathname === AI_CATALOG_PATH) {
      return Response.json(aiCatalog(DASHBOARD_SITE.url), { headers: AI_CATALOG_HEADERS });
    }
    return deployRedirect(request) ?? markdownResponse(request) ?? startFetch(request);
  },
} satisfies ExportedHandler<Env>;
