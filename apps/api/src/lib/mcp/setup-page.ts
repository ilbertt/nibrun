import { MCP_SERVER_CARD_PATH } from '@repo/global-constants';
import { MCP_RESOURCE } from '#lib/mcp/auth.ts';
import setupTemplate from '#lib/mcp/setup-page.html' with { type: 'text' };

export function requestsSetupPage(accept: string) {
  const mediaTypes = new Set(
    accept
      .toLowerCase()
      .split(',')
      .filter((range) => !/;\s*q\s*=\s*0(?:\.0*)?\s*(?:;|$)/.test(range))
      .map((range) => range.split(';', 1)[0]?.trim()),
  );
  return (
    mediaTypes.has('text/html') &&
    !mediaTypes.has('application/json') &&
    !mediaTypes.has('text/event-stream')
  );
}

export const MCP_SETUP_HTML = new HTMLRewriter()
  .on('[data-mcp-endpoint]', {
    element(span) {
      span.replace(MCP_RESOURCE.href);
    },
  })
  .on('a[href="{{serverCardPath}}"]', {
    element(link) {
      link.setAttribute('href', MCP_SERVER_CARD_PATH);
    },
  })
  .transform(setupTemplate);
