import { expect, test } from 'bun:test';
import { DEPLOY_PRESETS, deployLink, deploySuggestion } from '@repo/deploy-link';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRouter,
  defaultParseSearch,
  defaultStringifySearch,
  RouterContextProvider,
} from '@tanstack/react-router';
import { renderToStaticMarkup } from 'react-dom/server';
import { setupBrowserLocation } from '#tests/support/browser.ts';
import { imageSource } from '#tests/support/image-source.ts';

const location = setupBrowserLocation();
const { HandoffDeploy } = await import('#components/handoff/handoff-deploy.tsx');
const { tenantArguments } = await import('#lib/hooks/use-deploy-form.ts');
const { DeployRunProvider } = await import('#lib/providers/deploy-run-provider.tsx');
const { sessionQueryOptions } = await import('#queries/session.ts');
const { routeTree } = await import('#routeTree.gen.ts');
const { Route } = await import('#routes/deploy.tsx');

const image = imageSource();
const IMAGE_LINK = {
  image: image.reference,
  program: image.program,
  'working-directory': image.workingDirectory,
  name: 'busybox',
  arg: ['httpd', '-f'],
  minimal: true,
} satisfies ReturnType<typeof deployLink>;

async function deployPage(search: ReturnType<typeof deployLink>) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(sessionQueryOptions.queryKey, null);
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [`/deploy${defaultStringifySearch(search)}`] }),
  });
  await router.load();
  const markup = renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <RouterContextProvider router={router}>
        <DeployRunProvider onDeployed={undefined}>
          <HandoffDeploy binary={undefined} />
        </DeployRunProvider>
      </RouterContextProvider>
    </QueryClientProvider>,
  );
  return { markup, match: router.state.matches.find((match) => match.routeId === Route.id) };
}

test('a minimal image preset shows its source and keeps all settings in Advanced configuration', async () => {
  const { markup, match } = await deployPage(IMAGE_LINK);
  expect(match?.loaderDeps).toEqual({ linkedSource: image.reference });
  expect(markup).toContain(image.reference);
  expect(markup).toContain('Deploy busybox');
  expect(markup).toContain('Advanced configuration');
  expect(markup).not.toContain('Image reference');
  expect(markup).not.toContain('type="file"');

  let advancedHref = '';
  await new HTMLRewriter()
    .on('a[href^="/deploy"]', {
      element(link) {
        advancedHref = link.getAttribute('href')?.replaceAll('&amp;', '&') ?? '';
      },
    })
    .transform(new Response(markup))
    .text();
  const advanced = deployLink(defaultParseSearch(new URL(advancedHref, location.origin).search));
  expect(advanced).toMatchObject({ ...IMAGE_LINK, minimal: undefined });
});

test('a minimal image link that asks for an environment value still shows configuration', async () => {
  const { markup } = await deployPage({ ...IMAGE_LINK, env: ['API_TOKEN'] });
  expect(markup).toContain('Image reference');
  expect(markup).toContain('API_TOKEN');
  expect(markup).not.toContain('Advanced configuration');
});

test('the Bield preset keeps its launcher intact when the deploy form submits its arguments', () => {
  const { arg, ...preset } = DEPLOY_PRESETS.bield.deployLink;
  const link = deployLink(defaultParseSearch(defaultStringifySearch({ ...preset, arg })));
  const suggestion = deploySuggestion(link);

  expect(tenantArguments(suggestion.args?.join('\n') ?? '')).toEqual(arg);
});
