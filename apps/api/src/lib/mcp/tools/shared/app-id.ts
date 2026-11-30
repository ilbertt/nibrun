import { MCP_TOOL_NAMES } from '@repo/api-constants';
import { AppIdSchema } from '@repo/protocol';

export const ExistingAppIdSchema = {
  ...AppIdSchema,
  description: `The ID of the existing app to use. Find it in apps[].id from ${MCP_TOOL_NAMES.listApps}.`,
};
