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
import { MCP_SERVER_INFO } from '#lib/mcp/server-info.ts';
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
        <meta
          name="description"
          content="Connect your agent to nibrun with the Model Context Protocol and explore available skills and tools."
        />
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
          <ServerDetails />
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
            <div className="panel-face order-last col-span-full mt-2 hidden min-h-24 min-w-0 flex-col items-center justify-center gap-2 rounded-4xl border bg-card px-3 py-5 group-has-checked:flex sm:mt-3 sm:px-6">
              <ClientAction name={client.name} />
            </div>
          </div>
        ))}
      </fieldset>
    </section>
  );
}

function ClientAction({ name }: { name: string }) {
  switch (name) {
    case 'ChatGPT':
      return (
        <ConnectLink
          label="Open in ChatGPT"
          href="https://chatgpt.com/plugins/plugin_asdk_app_6adb2f973720819180a2f5f120acf928"
        />
      );
    case 'Claude':
      return <ConnectLink label="Add to Claude" href={CLAUDE_CONNECTOR.href} />;
    case 'Cursor': {
      const params = new URLSearchParams({
        name: PRODUCT_NAME,
        config: btoa(JSON.stringify({ url: ENDPOINT })),
      });
      return (
        <ConnectLink
          label="Add to Cursor"
          href={`cursor://anysphere.cursor-deeplink/mcp/install?${params}`}
        />
      );
    }
    case 'Claude Code':
      return (
        <SetupCommand
          command={`claude mcp add --transport http ${PRODUCT_NAME} ${ENDPOINT}`}
          next={`/mcp → ${PRODUCT_NAME}`}
        />
      );
    case 'Gemini CLI':
      return (
        <SetupCommand
          command={`gemini mcp add --transport http ${PRODUCT_NAME} ${ENDPOINT}`}
          next={`/mcp auth ${PRODUCT_NAME}`}
        />
      );
    case 'Hermes Agent':
      return (
        <SetupCommand
          command={`hermes mcp add ${PRODUCT_NAME} --url ${ENDPOINT} --auth oauth`}
          next={undefined}
        />
      );
    case 'OpenClaw':
      return (
        <SetupCommand
          command={`openclaw mcp add ${PRODUCT_NAME} --url ${ENDPOINT} --transport streamable-http --auth oauth`}
          next={`openclaw mcp login ${PRODUCT_NAME}`}
        />
      );
    case 'OmO':
    case 'OpenCode':
      return (
        <SetupCommand
          command={`opencode mcp add ${PRODUCT_NAME} --url ${ENDPOINT}`}
          next={`opencode mcp auth ${PRODUCT_NAME}`}
        />
      );
    default:
      return <CopyableCode value={ENDPOINT} label="server URL" />;
  }
}

function ConnectLink({ href, label }: { href: string; label: string }) {
  return (
    <Button size="lg" nativeButton={false} render={<a href={href} />}>
      {label}
    </Button>
  );
}

function SetupCommand({ command, next }: { command: string; next: string | undefined }) {
  return (
    <>
      <CopyableCode value={command} label="command" />
      {next && (
        <span className="text-muted-foreground text-sm">
          Then <code>{next}</code>
        </span>
      )}
    </>
  );
}

function CopyableCode({ value, label }: { value: string; label: string }) {
  return (
    <div className="code-surface flex min-w-0 max-w-full items-center justify-between gap-2 py-2 pr-2 pl-3 text-start sm:shrink-0">
      <code className="wrap-anywhere min-w-0 font-mono text-xs sm:text-sm">{value}</code>
      <CopyControls value={value} label={label}>
        Copy
      </CopyControls>
    </div>
  );
}

function CopyControls({
  value,
  label,
  children,
}: {
  value: string;
  label: string;
  children: string;
}) {
  return (
    <div data-copy-controls hidden>
      <Button
        variant="outline"
        size="sm"
        className="min-w-18"
        type="button"
        data-copy={value}
        aria-label={`Copy ${label}`}
        title={`Copy ${label}`}
      >
        {children}
      </Button>
      <span className="sr-only" role="status" />
    </div>
  );
}

function ServerDetails() {
  return (
    <section aria-labelledby="server-details-title" className="pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2 border-border/20 border-b pb-4">
        <h2 id="server-details-title" className="font-medium text-2xl max-[360px]:text-xl">
          MCP server details
        </h2>
        <a
          className="text-muted-foreground text-sm underline underline-offset-4 hover:text-foreground"
          href={MCP_SERVER_CARD_PATH}
        >
          Server card
        </a>
      </div>
      <p className="mt-4 text-pretty text-muted-foreground text-sm sm:text-base">
        {MCP_SERVER_INFO.description}
      </p>
    </section>
  );
}

function SkillCatalog() {
  return (
    <section id="skills" aria-labelledby="skills-title" className="scroll-mt-6 pb-10">
      <h2 id="skills-title" className="border-border/20 border-b pb-4 font-medium text-2xl">
        Skills <span className="text-muted-foreground">{MCP_SKILLS.length}</span>
      </h2>
      <ul className="mt-3">
        {MCP_SKILLS.map(({ descriptor: { uri, frontmatter }, text }) => (
          <li
            key={uri}
            data-mcp-skill={frontmatter.name}
            className="group/skill relative min-[360px]:[&_summary]:pr-34"
          >
            <CatalogEntry name={frontmatter.name} description={frontmatter.description} />
            <div className="top-5 right-0 group-has-open/skill:top-2 max-[360px]:pb-3 sm:top-6 sm:group-has-open/skill:top-3 min-[360px]:absolute">
              <CopyControls value={text} label={`SKILL.md for ${frontmatter.name}`}>
                Copy SKILL.md
              </CopyControls>
            </div>
            <textarea
              hidden
              readOnly
              aria-label={`${frontmatter.name} SKILL.md`}
              className="code-surface h-40 w-full p-3 font-mono text-xs"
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
        {MCP_TOOLS.map(({ name, config: { description } }) => (
          <li key={name} data-mcp-tool={name}>
            <CatalogEntry name={name} description={description} />
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground text-sm" role="status" data-no-tools />
    </section>
  );
}

function CatalogEntry({ name, description }: { name: string; description: string }) {
  return (
    <details className="group -mx-2 rounded-4xl px-2 open:bg-muted/70 hover:bg-muted/70">
      <summary className="flex cursor-pointer list-none items-center gap-3 py-3 group-open:pb-1 sm:gap-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span data-catalog-name className="wrap-anywhere font-medium text-base sm:text-lg">
            {name}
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
      <p className="wrap-anywhere pr-6 pb-3 text-muted-foreground text-sm sm:text-base">
        {description}
      </p>
    </details>
  );
}
