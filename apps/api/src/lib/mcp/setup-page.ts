import { MCP_SERVER_CARD_PATH } from '@repo/global-constants';
import { MCP_RESOURCE } from '#lib/mcp/auth.ts';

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

export const MCP_SETUP_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Connect to nibrun with MCP</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <style>
    :root { color-scheme: light dark; font: 100%/1.55 system-ui, sans-serif; }
    body { max-width: 42rem; margin: 8vh auto; padding: 0 1.5rem; }
    h1, h2 { line-height: 1.2; }
    h2 { margin-top: 2rem; font-size: 1.25rem; }
    pre { background: light-dark(#f1f3f5, #26282d); padding: 1rem; border-radius: .4rem; white-space: pre-wrap; overflow-wrap: anywhere; }
  </style>
</head>
<body><main>
  <img src="/favicon.svg" width="40" height="40" alt="nibrun">
  <h1>Connect to nibrun with MCP</h1>
  <p>Use the Model Context Protocol to deploy apps and inspect their logs, files and SQLite databases from your AI client.</p>
  <h2>ChatGPT</h2>
  <p><a href="https://chatgpt.com/plugins/plugin_asdk_app_6adb2f973720819180a2f5f120acf928">Open the official nibrun plugin in ChatGPT</a> and connect your nibrun account.</p>
  <h2>Claude</h2>
  <p><a href="https://claude.ai/customize/connectors?modal=add-custom-connector&amp;connectorName=nibrun&amp;connectorUrl=${encodeURIComponent(MCP_RESOURCE.href)}">Add nibrun to Claude</a>. Review the prefilled server URL, then continue to authorize the connection.</p>
  <h2>Claude Code</h2>
  <p>Run this command in your terminal:</p>
  <pre><code>claude mcp add --transport http nibrun ${MCP_RESOURCE.href}</code></pre>
  <p>Open <code>/mcp</code> in Claude Code, select nibrun and follow the sign-in prompt.</p>
  <h2>Other MCP clients</h2>
  <p>Add a remote HTTP server using this endpoint, then authorize the connection with your nibrun account.</p>
  <pre><code>${MCP_RESOURCE.href}</code></pre>
  <p><a href="${MCP_SERVER_CARD_PATH}">View the MCP server card</a></p>
</main></body>
</html>`;
