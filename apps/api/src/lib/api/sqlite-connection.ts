import { AppIdSchema, GuestPathSchema, TimestampSchema } from '@repo/protocol';
import { Type } from '@sinclair/typebox';
import { SqliteConnectionIdSchema } from '#lib/api/identifiers.ts';

export const SqliteConnectionSchema = Type.Object({
  id: SqliteConnectionIdSchema,
  appId: AppIdSchema,
  sqlite_file_path: {
    ...GuestPathSchema,
    description: 'Database file on the app’s persistent volume. For data/app.db use /app.db.',
  },
  createdAt: TimestampSchema,
  url: Type.String({ format: 'uri' }),
});
export type SqliteConnection = typeof SqliteConnectionSchema.static;
