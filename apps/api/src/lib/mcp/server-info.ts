import type { Implementation } from '@modelcontextprotocol/server';
import { DASHBOARD_SITE, MCP_SERVER_TITLE, PRODUCT_NAME, WWW_SITE } from '@repo/global-constants';

export const MCP_SERVER_INFO = {
  name: PRODUCT_NAME,
  version: '0.1.0',
  title: MCP_SERVER_TITLE,
  description:
    'Deploy Linux binaries as HTTPS apps, manage settings, inspect logs and files, and query SQLite.',
  websiteUrl: WWW_SITE.url,
  icons: [{ src: `${DASHBOARD_SITE.url}/favicon.svg`, mimeType: 'image/svg+xml', sizes: ['any'] }],
} satisfies Implementation;
