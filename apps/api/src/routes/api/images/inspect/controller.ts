import { publicSchema } from '@repo/typebox-extensions';
import { Value } from '@sinclair/typebox/value';
import { Elysia, StatusMap } from 'elysia';
import { inspectPublicImage } from '#lib/inspect-public-image.ts';
import {
  InspectImageQuerySchema,
  InspectImageResponseSchema,
} from '#routes/api/images/inspect/model.ts';
import { loggerPlugin } from '#services/plugins.ts';

export const ImagesInspectController = new Elysia()
  .use(loggerPlugin('imagesInspectController'))
  .get(
    '/images/inspect',
    async ({ query: queryInput, status }) => {
      const query = Value.Parse(InspectImageQuerySchema, queryInput);
      const inspected = await inspectPublicImage({
        reference: query.reference,
        fetch: ({ url, init }) => fetch(url, init),
      });
      return status(StatusMap.OK, inspected);
    },
    {
      query: publicSchema(InspectImageQuerySchema),
      response: { [StatusMap.OK]: publicSchema(InspectImageResponseSchema) },
    },
  );
