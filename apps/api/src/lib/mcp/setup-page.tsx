import { MCP_SERVER_CARD_PATH, PRODUCT_NAME, WWW_SITE } from '@repo/global-constants';
import { Button } from '@repo/ui/components/button';
import { Card, CardContent } from '@repo/ui/components/card';
import { Input } from '@repo/ui/components/input';
import { BrandMark } from '@repo/ui/custom/brand-mark';
import { NibrunMark } from '@repo/ui/custom/nibrun-mark';
import { PageBackdrop } from '@repo/ui/custom/page-backdrop';
import { themeScript } from '@repo/ui/custom/theme-script';
import { renderToStaticMarkup } from 'react-dom/server';
import { MCP_RESOURCE } from '#lib/mcp/auth.ts';
import { setupPageScript } from '#lib/mcp/setup-page-script.ts';
import { MCP_TOOLS } from '#lib/mcp/tools/registry.ts';

const TITLE = 'Connect to nibrun with MCP';
const ENDPOINT = MCP_RESOURCE.href;
const CLAUDE_CONNECTOR = new URL('https://claude.ai/customize/connectors');
CLAUDE_CONNECTOR.search = new URLSearchParams({
  modal: 'add-custom-connector',
  connectorName: PRODUCT_NAME,
  connectorUrl: ENDPOINT,
}).toString();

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

export function renderMcpSetupPage(stylesheets: readonly string[]): string {
  const markup = renderToStaticMarkup(
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{TITLE}</title>
        <link rel="canonical" href={ENDPOINT} />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {stylesheets.map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
        <script>{themeScript}</script>
      </head>
      <body>
        <PageBackdrop />
        <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-6 pt-5 pb-8">
          <a href={WWW_SITE.url}>
            <BrandMark />
          </a>
          <Button variant="ghost" nativeButton={false} render={<a href={MCP_SERVER_CARD_PATH} />}>
            Server card
          </Button>
        </header>
        <main className="mx-auto w-full max-w-3xl px-6 pb-16">
          <SetupHero />
          <ClientSetup />
          <ToolCatalog />
        </main>
        <script>{setupPageScript}</script>
      </body>
    </html>,
  );
  return `<!doctype html>${markup}`;
}

function SetupHero() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-5 py-5 text-center sm:py-8">
        <NibrunMark className="size-12" />
        <div className="flex flex-col items-center gap-3">
          <h1 className="text-balance font-semibold text-4xl tracking-tight sm:text-5xl">
            {TITLE}
          </h1>
          <p className="max-w-md text-pretty text-base text-muted-foreground">
            Use the Model Context Protocol to deploy apps and inspect logs, files and SQLite
            databases from your AI.
          </p>
        </div>
        <CopyableCode value={ENDPOINT} label="server URL" />
        <Button
          size="lg"
          className="bg-foreground text-background hover:bg-foreground/85"
          nativeButton={false}
          render={<a href="#setup" />}
        >
          Set up your client
        </Button>
      </CardContent>
    </Card>
  );
}

function ClientSetup() {
  return (
    <section id="setup" aria-labelledby="setup-title" className="py-12">
      <h2 id="setup-title" className="mb-4 font-semibold text-2xl tracking-tight">
        Connect your AI
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          size="lg"
          variant="outline"
          nativeButton={false}
          render={
            <a href="https://chatgpt.com/plugins/plugin_asdk_app_6adb2f973720819180a2f5f120acf928" />
          }
        >
          Open in ChatGPT
        </Button>
        <Button
          size="lg"
          variant="outline"
          nativeButton={false}
          render={<a href={CLAUDE_CONNECTOR.href} />}
        >
          Add to Claude
        </Button>
      </div>
      <p className="mt-4 text-muted-foreground text-sm">
        Sign in with your nibrun account to authorize the connection.
      </p>
      <div className="mt-8 grid gap-6">
        <div className="grid gap-2">
          <h3 className="font-semibold text-lg">Claude Code</h3>
          <p className="text-muted-foreground text-sm">Run this command in your terminal:</p>
          <CopyableCode
            value={`claude mcp add --transport http ${PRODUCT_NAME} ${ENDPOINT}`}
            label="command"
          />
          <p className="text-muted-foreground text-sm">
            Open <code>/mcp</code> in Claude Code, select nibrun and follow the sign-in prompt.
          </p>
        </div>
        <div>
          <h3 className="mb-2 font-semibold text-lg">Other MCP clients</h3>
          <p className="text-muted-foreground text-sm">
            Add the server URL above as a remote HTTP server, then authorize the connection with
            your nibrun account.
          </p>
        </div>
      </div>
    </section>
  );
}

function CopyableCode({ value, label }: { value: string; label: string }) {
  return (
    <div className="code-surface flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-start">
      <code className="wrap-anywhere min-w-0 font-mono text-sm">{value}</code>
      <div data-copy-controls hidden>
        <Button
          variant="ghost"
          size="sm"
          className="min-w-16"
          type="button"
          data-copy={value}
          aria-label={`Copy ${label}`}
        >
          Copy
        </Button>
        <span className="sr-only" role="status" />
      </div>
    </div>
  );
}

function ToolCatalog() {
  return (
    <section aria-labelledby="tools-title" className="border-border/60 border-t pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tools-title" className="font-semibold text-2xl tracking-tight">
          {`Tools (${MCP_TOOLS.length})`}
        </h2>
        <div className="w-full sm:w-56" data-tool-search hidden>
          <Input type="search" aria-label="Filter tools" placeholder="Filter tools" />
        </div>
      </div>
      <ul className="mt-4 divide-y divide-border/40">
        {MCP_TOOLS.map(({ name, config: { title, description } }) => (
          <li key={name} data-mcp-tool={name} className="py-4">
            <h3 className="font-semibold text-lg">{title}</h3>
            <code className="wrap-anywhere font-mono text-muted-foreground text-xs">{name}</code>
            <p className="mt-2 text-muted-foreground text-sm">{description}</p>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground text-sm" role="status" data-no-tools />
    </section>
  );
}
