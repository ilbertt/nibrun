import type { StudioWorkspaceProps, WorkspaceObjectReader } from '@libredb/studio/workspace';
import {
  SQLITE_OBJECT_KINDS,
  SQLITE_WORKSPACE_CAPABILITIES,
  SQLITE_WORKSPACE_FEATURES,
} from '#lib/capabilities.ts';
import { describeSqliteObject, listSqliteObjects, readSqliteSchema } from '#lib/catalog.ts';
import { createSqliteDatabase } from '#lib/client.ts';
import { type SqliteConnection, validateSqliteConnection } from '#lib/connection.ts';
import { executeWorkspaceQuery } from '#lib/workspace-query.ts';

export function createSqliteWorkspace(input: SqliteConnection) {
  const connection = validateSqliteConnection(input);
  const database = createSqliteDatabase(connection);
  const connectionId = connection.url;
  let startupObjects: Awaited<ReturnType<typeof listSqliteObjects>> | undefined;

  async function prepare(): Promise<void> {
    startupObjects = await listSqliteObjects(database);
  }

  function readObjects() {
    return startupObjects ?? listSqliteObjects(database);
  }

  function assertConnection(id: string): void {
    if (id !== connectionId) {
      throw new Error('Unknown SQLite connection.');
    }
  }

  async function onQueryExecute(...args: Parameters<StudioWorkspaceProps['onQueryExecute']>) {
    const [id, sql, options] = args;
    assertConnection(id);
    startupObjects = undefined;
    return await executeWorkspaceQuery({ database, sql, options });
  }

  async function onSchemaFetch(id: string) {
    assertConnection(id);
    try {
      return await readSqliteSchema({ database, objects: await readObjects() });
    } finally {
      startupObjects = undefined;
    }
  }

  function listContainers(...args: Parameters<WorkspaceObjectReader['listContainers']>) {
    assertConnection(args[0]);
    return Promise.resolve([]);
  }

  async function countObjects(...args: Parameters<WorkspaceObjectReader['countObjects']>) {
    assertConnection(args[0]);
    const objects = await readObjects();
    return Object.fromEntries(
      SQLITE_OBJECT_KINDS.map((kind) => [
        kind.id,
        { count: objects.filter((object) => object.kind === kind.id).length },
      ]),
    );
  }

  async function listObjects(...args: Parameters<WorkspaceObjectReader['listObjects']>) {
    const [id, , kind] = args;
    assertConnection(id);
    return (await readObjects()).filter((object) => object.kind === kind);
  }

  async function describeObject(
    ...args: Parameters<NonNullable<WorkspaceObjectReader['describeObject']>>
  ) {
    const [id, path] = args;
    assertConnection(id);
    return await describeSqliteObject({ database, path });
  }

  const props: StudioWorkspaceProps = {
    connections: [
      {
        id: connectionId,
        name: 'SQLite database',
        type: 'sqlite',
        capabilities: SQLITE_WORKSPACE_CAPABILITIES,
      },
    ],
    onQueryExecute,
    onSchemaFetch,
    onObjectsFetch: { listContainers, countObjects, listObjects, describeObject },
    features: SQLITE_WORKSPACE_FEATURES,
  };
  return { props, url: connection.url, prepare, close: database.close };
}

export type SqliteWorkspace = ReturnType<typeof createSqliteWorkspace>;
