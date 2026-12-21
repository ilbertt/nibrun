import { AI_CATALOG_HEADERS, AI_CATALOG_PATH, aiCatalog } from '@repo/global-constants';
import { Elysia } from 'elysia';
import { MCP_RESOURCE } from '#lib/mcp/auth.ts';

export const WellKnownAiCatalogController = new Elysia().get(
  AI_CATALOG_PATH,
  () => Response.json(aiCatalog(MCP_RESOURCE.origin), { headers: AI_CATALOG_HEADERS }),
  { detail: { hide: true } },
);
