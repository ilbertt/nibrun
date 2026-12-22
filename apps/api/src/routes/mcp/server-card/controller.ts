import { MCP_SERVER_CARD_MEDIA_TYPE, MCP_SERVER_CARD_PATH } from '@repo/global-constants';
import { Elysia } from 'elysia';
import { MCP_RESOURCE } from '#lib/mcp/auth.ts';
import { MCP_SERVER_INFO } from '#lib/mcp/server-info.ts';

export const McpServerCardController = new Elysia().get(
  MCP_SERVER_CARD_PATH,
  () =>
    Response.json(
      {
        $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
        ...MCP_SERVER_INFO,
        name: `com.nibrun/${MCP_SERVER_INFO.name}`,
        remotes: [{ type: 'streamable-http', url: MCP_RESOURCE.href }],
      },
      {
        headers: {
          'Content-Type': MCP_SERVER_CARD_MEDIA_TYPE,
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=300',
        },
      },
    ),
  { detail: { hide: true } },
);
