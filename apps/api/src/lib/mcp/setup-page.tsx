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
import { MCP_SKILLS } from '#lib/mcp/skills.ts';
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
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-1 px-4 pt-5 sm:px-6">
          <a href={WWW_SITE.url}>
            <BrandMark />
          </a>
          <nav className="flex items-center sm:gap-2">
            <Button
              size="sm"
              variant="ghost"
              className="px-2"
              nativeButton={false}
              render={<a href="#skills" />}
            >
              Skills
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="px-2"
              nativeButton={false}
              render={<a href="#tools" />}
            >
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
          <SkillCatalog />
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

function SkillCatalog() {
  return (
    <section id="skills" aria-labelledby="skills-title" className="scroll-mt-6 pb-10">
      <h2 id="skills-title" className="border-border/20 border-b pb-4 font-medium text-2xl">
        Skills <span className="text-muted-foreground">{MCP_SKILLS.length}</span>
      </h2>
      <ul className="mt-3">
        {MCP_SKILLS.map(({ uri, frontmatter }) => (
          <li key={uri} data-mcp-skill={frontmatter.name}>
            <CatalogEntry
              title={frontmatter.name}
              description={frontmatter.description}
              toolName={undefined}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ToolCatalog() {
  return (
    <section id="tools" aria-labelledby="tools-title" className="scroll-mt-6">
      <div className="flex items-center justify-between gap-3 border-border/20 border-b pb-4">
        <h2 id="tools-title" className="shrink-0 font-medium text-2xl">
          Tools <span className="text-muted-foreground">{MCP_TOOLS.length}</span>
        </h2>
        <div className="min-w-0 max-w-56" data-tool-search hidden>
          <Input type="search" aria-label="Filter tools" placeholder="Filter tools" />
        </div>
      </div>
      <ul className="mt-3">
        {MCP_TOOLS.map(({ name, config: { title, description } }) => (
          <li key={name} data-mcp-tool={name}>
            <CatalogEntry title={title} description={description} toolName={name} />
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

function CatalogEntry({
  title,
  description,
  toolName,
}: {
  title: string;
  description: string;
  toolName: string | undefined;
}) {
  return (
    <details className="group rounded-4xl open:bg-muted/70 hover:bg-muted/70">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-2 py-3 group-open:pb-1 sm:gap-4 sm:px-3 [&::-webkit-details-marker]:hidden">
        <CatalogIcon kind={toolName ? 'tool' : 'skill'} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="wrap-anywhere font-medium text-base sm:text-lg">{title}</span>
            {toolName && (
              <code className="wrap-anywhere rounded-xl border border-border/20 bg-card px-1.5 py-0.5 font-mono text-muted-foreground text-xs">
                {toolName}
              </code>
            )}
          </span>
          <span
            aria-hidden="true"
            className="mt-1 block truncate text-muted-foreground text-sm group-open:hidden sm:text-base"
          >
            {description}
          </span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
        >
          <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </summary>
      <p className="wrap-anywhere pr-6 pb-3 pl-11 text-muted-foreground text-sm sm:pl-13 sm:text-base">
        {description}
      </p>
    </details>
  );
}

function CatalogIcon({ kind }: { kind: 'skill' | 'tool' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0">
      {kind === 'skill' ? (
        <>
          <path fill="#9277df" d="m3 11 9 5 9-5v6l-9 5-9-5z" />
          <path fill="#ff896f" d="m3 6 9 5 9-5v6l-9 5-9-5z" />
          <path fill="#ffcb80" d="m3 6 9-5 9 5-9 5z" />
          <path fill="white" opacity=".3" d="m3 6 9 5v11l-9-5z" />
        </>
      ) : (
        <>
          <rect x="2" y="3" width="20" height="18" rx="4" className="fill-primary/20" />
          <path
            d="m9 8-4 4 4 4m6-8 4 4-4 4"
            fill="none"
            className="stroke-primary"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
