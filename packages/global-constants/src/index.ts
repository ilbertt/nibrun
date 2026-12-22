/** biome-ignore-all lint/performance/noBarrelFile: index is the only allowed file where we can export other files */

export { CLI_INSTALL_COMMAND, CLI_INSTALL_SCRIPT_URL } from '#cli.ts';
export { DASHBOARD_DEPLOY_PATH, WWW_DEPLOY_PATH } from '#deployment.ts';
export {
  GITHUB_PACKAGES_URL,
  GITHUB_REPO_NAME,
  GITHUB_REPO_OWNER,
  GITHUB_REPO_SLUG,
  GITHUB_REPO_URL,
} from '#github.ts';
export { LLMS_TXT_PATH } from '#llms.ts';
export {
  AI_CATALOG_HEADERS,
  AI_CATALOG_PATH,
  aiCatalog,
  MCP_PATH,
  MCP_SERVER_CARD_MEDIA_TYPE,
  MCP_SERVER_CARD_PATH,
  MCP_SERVER_TITLE,
} from '#mcp.ts';
export {
  NIBRUNNER_APP_DIRECTORY,
  NIBRUNNER_EXECUTABLE_PATH,
  NIBRUNNER_EXPORTS_DIRECTORY,
  NIBRUNNER_FILESYSTEM_SOCKET,
  NIBRUNNER_GUEST_CONNECTIONS_SOCKET,
} from '#nibrunner.ts';
export {
  ADD_ON_MONTHLY_USD,
  ANONYMOUS_APP_LIFETIME_MINUTES,
  CUSTOM_DOMAIN_PRICING_NOTICE,
  type PaidPlanId,
  type PlanId,
  PRICING_PLANS,
  PRICING_PLANS_LIST,
  type PricingPlan,
} from '#pricing.ts';
export {
  BASE_DOMAIN,
  DASHBOARD_SITE,
  HELLO_EMAIL,
  PRODUCT_NAME,
  type Site,
  STATUS_PAGE_URL,
  SUPPORT_EMAIL,
  WWW_PRIVACY_PATH,
  WWW_SITE,
  WWW_SUPPORT_PATH,
  WWW_TAGLINE,
  WWW_TERMS_PATH,
} from '#sites.ts';
