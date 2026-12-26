import { deployAppTool } from '#lib/mcp/tools/deploy-app.ts';
import { getAppTool } from '#lib/mcp/tools/get-app.ts';
import { listAppsTool } from '#lib/mcp/tools/list-apps.ts';
import { listFilesTool } from '#lib/mcp/tools/list-files.ts';
import { prepareDeployTool } from '#lib/mcp/tools/prepare-deploy.ts';
import { queryDatabaseTool } from '#lib/mcp/tools/query-database.ts';
import { readLogsTool } from '#lib/mcp/tools/read-logs.ts';
import { updateAppTool } from '#lib/mcp/tools/update-app.ts';

export const MCP_TOOLS = [
  listAppsTool,
  getAppTool,
  readLogsTool,
  deployAppTool,
  prepareDeployTool,
  listFilesTool,
  queryDatabaseTool,
  updateAppTool,
] as const;
