import { MCP_SERVER_CARD_PATH, PRODUCT_NAME, WWW_SITE } from '@repo/global-constants';
import { Button } from '@repo/ui/components/button';
import { Input } from '@repo/ui/components/input';
import { BrandMark } from '@repo/ui/custom/brand-mark';
import { McpMark } from '@repo/ui/custom/mcp-mark';
import { NibrunMark } from '@repo/ui/custom/nibrun-mark';
import { PageBackdrop } from '@repo/ui/custom/page-backdrop';
import { ProviderIcon } from '@repo/ui/custom/provider-icon';
import { themeScript } from '@repo/ui/custom/theme-script';
import { PROVIDERS } from '@repo/ui/lib/providers';
import { cn } from '@repo/ui/lib/utils';
import { renderToStaticMarkup } from 'react-dom/server';
import { MCP_RESOURCE } from '#lib/mcp/auth.ts';
import { setupPageScript } from '#lib/mcp/setup-page-script.ts';
import { MCP_TOOLS } from '#lib/mcp/tools/registry.ts';

const TITLE = 'Connect to nibrun with MCP';
const ENDPOINT = MCP_RESOURCE.href;
const OTHER_AGENT = 'Other agent';
const CLIENTS = [
  ...PROVIDERS.flatMap((provider) =>
    provider.name === 'Claude' ? [provider, { ...provider, name: 'Claude Code' }] : [provider],
  ),
  { name: OTHER_AGENT },
];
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
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-6 pt-5">
          <a href={WWW_SITE.url}>
            <BrandMark />
          </a>
          <nav className="flex items-center gap-2">
            <Button size="sm" variant="ghost" nativeButton={false} render={<a href="#tools" />}>
              Tools
            </Button>
            <Button size="sm" nativeButton={false} render={<a href="/" />}>
              Dashboard
            </Button>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-4xl px-4 pb-16 sm:px-6">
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
    <div className="flex flex-col items-center gap-3 pt-8 pb-6 text-center sm:gap-4 sm:pt-12 sm:pb-8">
      <div aria-hidden="true" className="mb-2 flex items-center">
        <NibrunMark className="key-face size-10 -rotate-6 rounded-4xl border sm:size-12" />
        <div className="relative flex w-16 justify-center border-primary border-t-2 border-dotted">
          <span className="absolute -top-1.5 size-2.5 rounded-full bg-primary motion-safe:animate-live-halo" />
          <span className="absolute -top-1.5 size-2.5 rounded-full bg-primary" />
        </div>
        <McpMark className="key-face size-10 rotate-6 rounded-4xl border bg-card p-1.5 sm:size-12" />
      </div>
      <h1 className="text-balance font-semibold text-[min(9.4vw,3.75rem)] leading-none tracking-tight">
        Connect your agent<span className="text-primary">.</span>
      </h1>
      <p className="max-w-lg text-balance text-muted-foreground sm:text-lg">
        Deploy apps, check logs, and query your database from the chat you already use.
      </p>
    </div>
  );
}

function ClientSetup() {
  return (
    <section id="setup" aria-label="Agent setup" className="pb-14 sm:pb-20">
      <fieldset className="grid min-w-0 grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-7 sm:gap-x-3 sm:gap-y-4">
        <legend className="sr-only">Choose your agent</legend>
        {CLIENTS.map((client) => (
          <div className="group contents" key={client.name}>
            <label
              className={cn(
                'key-face relative flex cursor-pointer items-center gap-2 rounded-4xl border border-border/40 bg-card px-1 py-3 text-center font-medium text-xs leading-tight transition-colors hover:border-primary has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 md:text-sm md:leading-tight',
                client.name === OTHER_AGENT
                  ? 'col-span-full justify-center sm:col-span-2 sm:flex-col'
                  : 'flex-col',
              )}
            >
              <input
                type="radio"
                name="agent"
                value={client.name}
                defaultChecked={client === CLIENTS[0]}
                className="peer sr-only"
              />
              <span className="absolute top-2 right-2 hidden size-2 rounded-full bg-primary peer-checked:block" />
              {'icon' in client ? (
                <ProviderIcon provider={client} className="size-6 sm:size-8" />
              ) : (
                <McpMark className="size-6 sm:size-8" />
              )}
              {client.name}
            </label>
            <div className="panel-face order-last col-span-full mt-2 hidden min-w-0 flex-col items-start justify-between gap-4 rounded-4xl border bg-card p-5 group-has-checked:flex sm:mt-3 sm:flex-row sm:items-center sm:gap-8 sm:p-7">
              <ClientInstructions name={client.name} />
            </div>
          </div>
        ))}
      </fieldset>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">MCP server URL</h2>
          <p className="text-muted-foreground text-sm">
            For any Model Context Protocol client that supports remote HTTP servers.
          </p>
        </div>
        <CopyableCode value={ENDPOINT} label="server URL" />
      </div>
    </section>
  );
}

function ClientInstructions({ name }: { name: string }) {
  const { step, command, link } = connectionInstructions(name);
  return (
    <>
      <div className="grid w-full min-w-0 gap-2">
        <h2 className="font-semibold text-xl tracking-tight">
          {name === OTHER_AGENT ? 'Connect another agent' : `Connect ${name}`}
        </h2>
        <p className="text-muted-foreground text-sm">{step} Sign in to nibrun to approve access.</p>
        {command && <CopyableCode value={command} label="command" />}
      </div>
      {link && (
        <Button size="lg" nativeButton={false} render={<a href={link.href} />}>
          {link.label}
        </Button>
      )}
    </>
  );
}

function connectionInstructions(name: string) {
  switch (name) {
    case OTHER_AGENT:
      return {
        step: 'In your agent’s MCP settings, add a remote HTTP server named nibrun. Paste the URL below and choose OAuth if prompted.',
      };
    case 'ChatGPT':
      return {
        step: 'Open the nibrun app in ChatGPT and select Connect.',
        link: {
          label: 'Open in ChatGPT',
          href: 'https://chatgpt.com/plugins/plugin_asdk_app_6adb2f973720819180a2f5f120acf928',
        },
      };
    case 'Claude':
      return {
        step: 'Add nibrun as a custom connector in Claude.',
        link: { label: 'Add to Claude', href: CLAUDE_CONNECTOR.href },
      };
    case 'Cursor': {
      const params = new URLSearchParams({
        name: PRODUCT_NAME,
        config: btoa(JSON.stringify({ url: ENDPOINT })),
      });
      return {
        step: 'Open Cursor and confirm the installation of the nibrun MCP server.',
        link: {
          label: 'Add to Cursor',
          href: `cursor://anysphere.cursor-deeplink/mcp/install?${params}`,
        },
      };
    }
    case 'Claude Code':
      return {
        step: 'Run this command in your terminal, then open /mcp in Claude Code and select nibrun.',
        command: `claude mcp add --transport http ${PRODUCT_NAME} ${ENDPOINT}`,
      };
    case 'Gemini CLI':
      return {
        step: 'Run this command in your terminal, then use /mcp auth nibrun in Gemini CLI.',
        command: `gemini mcp add --transport http ${PRODUCT_NAME} ${ENDPOINT}`,
      };
    case 'GitHub Copilot':
      return {
        step: 'In VS Code, run “MCP: Add Server” from the Command Palette, choose HTTP, and paste the URL below.',
      };
    case 'Hermes Agent':
      return {
        step: 'Run this command in your terminal to add nibrun to Hermes.',
        command: `hermes mcp add ${PRODUCT_NAME} --url ${ENDPOINT} --auth oauth`,
      };
    case 'OpenClaw':
      return {
        step: 'Run this command in your terminal, then run openclaw mcp login nibrun.',
        command: `openclaw mcp add ${PRODUCT_NAME} --url ${ENDPOINT} --transport streamable-http --auth oauth`,
      };
    case 'OmO':
    case 'OpenCode':
      return {
        step: 'Add nibrun to OpenCode, then run opencode mcp auth nibrun.',
        command: `opencode mcp add ${PRODUCT_NAME} --url ${ENDPOINT}`,
      };
    case 'Pi':
      return {
        step: 'Use a Pi extension that supports remote MCP servers and OAuth, then add nibrun with the URL below.',
      };
    default:
      return {
        step: `In ${name}’s MCP settings, add nibrun as a remote HTTP server using the URL below.`,
      };
  }
}

function CopyableCode({ value, label }: { value: string; label: string }) {
  return (
    <div className="code-surface flex min-w-0 max-w-full items-center justify-between gap-2 py-2 pr-2 pl-3 text-start sm:shrink-0">
      <code className="wrap-anywhere min-w-0 font-mono text-xs sm:text-sm">{value}</code>
      <div data-copy-controls hidden>
        <Button
          variant="outline"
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
    <section id="tools" aria-labelledby="tools-title" className="border-border/40 border-t pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tools-title" className="font-semibold text-2xl tracking-tight sm:text-3xl">
          What your agent can do<span className="text-primary">.</span>
        </h2>
        <div className="w-full sm:w-56" data-tool-search hidden>
          <Input
            type="search"
            aria-label="Filter tools"
            placeholder={`Filter ${MCP_TOOLS.length} tools`}
          />
        </div>
      </div>
      <ul className="mt-6 divide-y divide-border/20">
        {MCP_TOOLS.map(({ name, config: { title, description } }) => (
          <li key={name} data-mcp-tool={name}>
            <details className="group">
              <summary className="grid cursor-pointer list-none grid-cols-[auto_1fr] items-center gap-x-3 py-4 font-medium hover:text-primary sm:grid-cols-[auto_1fr_auto] [&::-webkit-details-marker]:hidden">
                <span
                  aria-hidden="true"
                  className="font-mono text-primary text-xl group-open:rotate-45"
                >
                  +
                </span>
                {title}
                <code className="col-start-2 font-mono text-muted-foreground text-xs sm:col-start-3">
                  {name}
                </code>
              </summary>
              <p className="wrap-anywhere pb-5 pl-6 text-muted-foreground text-sm leading-relaxed">
                {description}
              </p>
            </details>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground text-sm" role="status" data-no-tools />
      <a
        className="mt-6 inline-block text-muted-foreground text-sm underline underline-offset-4 hover:text-foreground"
        href={MCP_SERVER_CARD_PATH}
      >
        MCP server card
      </a>
    </section>
  );
}
