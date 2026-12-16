import { lstatSync, unlinkSync } from 'node:fs';
import { Elysia } from 'elysia';
import { clientCorsPlugin } from '#lib/cors.ts';
import { elysiaErrorHandler } from '#lib/errors.ts';
import { requestResponsePlugin } from '#lib/request-response.ts';
import { ApiController } from '#routes/api/controller.ts';
import { RootController } from '#routes/controller.ts';
import { InternalController } from '#routes/internal/controller.ts';

function createBaseApp() {
  return new Elysia({ normalize: false }).onError(elysiaErrorHandler).use(requestResponsePlugin);
}

export function createPublicApp() {
  return createBaseApp().use(clientCorsPlugin).use(ApiController).use(RootController);
}

export function createInternalApp() {
  return createBaseApp().use(InternalController);
}

export function listenForAgents(unix: string) {
  // The API is the only writer on this volume. A killed process leaves
  // its socket behind and Bun refuses to bind over it.
  if (lstatSync(unix, { throwIfNoEntry: false })?.isSocket()) {
    unlinkSync(unix);
  }
  return createInternalApp().listen({ unix });
}
