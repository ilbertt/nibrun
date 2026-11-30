import { Elysia } from 'elysia';
import { NotFoundError } from '#lib/errors.ts';
import { RoutePrefix } from '#lib/routes/prefixes.ts';
import { WellKnownAiCatalogController } from '#routes/.well-known/ai-catalog.json/controller.ts';
import { WellKnownManufactVerificationController } from '#routes/.well-known/manufact-verification.txt/controller.ts';
import { WellKnownOAuthAuthorizationServerController } from '#routes/.well-known/oauth-authorization-server/controller.ts';
import { WellKnownOAuthProtectedResourceController } from '#routes/.well-known/oauth-protected-resource/controller.ts';
import { WellKnownOAuthProtectedResourceMcpController } from '#routes/.well-known/oauth-protected-resource/mcp/controller.ts';
import { WellKnownOpenAIAppsChallengeController } from '#routes/.well-known/openai-apps-challenge/controller.ts';
import { McpController } from '#routes/mcp/controller.ts';
import { McpServerCardController } from '#routes/mcp/server-card/controller.ts';
import { AssetsServicePlugin } from '#services/plugins.ts';

function createRootController() {
  const controller = new Elysia()
    .use(AssetsServicePlugin)
    .use(McpServerCardController)
    .use(WellKnownAiCatalogController)
    .use(WellKnownManufactVerificationController)
    .use(WellKnownOAuthAuthorizationServerController)
    .use(WellKnownOAuthProtectedResourceController)
    .use(WellKnownOAuthProtectedResourceMcpController)
    .use(WellKnownOpenAIAppsChallengeController)
    .use(McpController);
  const { assetsService } = controller.decorator;

  for (const [path, response] of assetsService.routes()) {
    controller.get(path, response);
  }

  // A mount, not a `*` route: a wildcard route is greedy within its method and
  // would shadow anything else answering that method — a `GET *` here swallows
  // every GET a sibling controller binds to a wildcard of its own. A mount runs
  // only once no other route has matched, which is what a fallback means.
  controller.mount((request) => {
    const { pathname } = new URL(request.url);
    const response = isClientRoutePath(pathname) ? assetsService.fallback(request) : null;
    if (!response) {
      throw new NotFoundError();
    }

    return response;
  });

  return controller;
}

// Every prefix the server answers. A path missing from here falls through to the
// dashboard's index, so an agent calling a route that does not exist would be
// handed HTML and a 200 instead of the 404 that would tell it what is wrong.
const SERVED_PREFIXES = [
  RoutePrefix.Api,
  RoutePrefix.Internal,
  RoutePrefix.Mcp,
  RoutePrefix.WellKnown,
];

function isClientRoutePath(pathname: string): boolean {
  return !SERVED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export const RootController = createRootController();
