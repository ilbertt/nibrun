export const SQLITE_CATALOG_KINDS = ['table', 'view'] as const;
export const SQLITE_CATALOG_SQL = `SELECT name, type FROM sqlite_schema WHERE type IN (${SQLITE_CATALOG_KINDS.map(() => '?').join(', ')}) AND name NOT GLOB 'sqlite_*' ORDER BY name`;
