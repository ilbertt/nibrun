import { BASE_DOMAIN, PRODUCT_NAME } from '#sites.ts';

export const MCP_PATH = '/mcp';
export const MCP_SERVER_CARD_PATH = `${MCP_PATH}/server-card`;
export const MCP_SERVER_CARD_MEDIA_TYPE = 'application/mcp-server-card+json';
export const MCP_SERVER_TITLE = `${PRODUCT_NAME} app hosting`;

export const AI_CATALOG_PATH = '/.well-known/ai-catalog.json';
export const AI_CATALOG_HEADERS = {
  'Content-Type': 'application/ai-catalog+json',
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'public, max-age=300',
};

export function aiCatalog(serverOrigin: string) {
  return {
    specVersion: '1.0',
    entries: [
      {
        identifier: `urn:air:${BASE_DOMAIN}:mcp:${PRODUCT_NAME}`,
        displayName: MCP_SERVER_TITLE,
        type: MCP_SERVER_CARD_MEDIA_TYPE,
        url: new URL(MCP_SERVER_CARD_PATH, serverOrigin).href,
      },
    ],
  };
}
