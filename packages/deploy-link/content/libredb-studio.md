LibreDB Studio is a browser workspace for exploring schemas, browsing tables and running SQL
against PostgreSQL, MySQL, SQLite and other databases. See the
[project](https://github.com/libredb/libredb-studio) for supported engines and features.

## Quick start

1. Choose an admin password and a separate random `JWT_SECRET` of at least 32 characters.
   The form asks for both before deploying. Keep the secret: it signs sessions and also protects
   saved database credentials.
2. Click **Deploy on nibrun**. The runtime and application are downloaded automatically;
   there is nothing to compile or install.
3. Open the URL and sign in as `admin@libredb.org` with your chosen password. You can change
   the email under **Advanced configuration → Environment variables** before deploying.
4. Try the bundled sample database or add a connection to a database your app can reach.

Saved settings, connections and local databases live on the persistent volume and survive
redeploys. Do not replace `JWT_SECRET` without planning how to re-enter saved connection passwords.

## Good to know

The preset runs the official LibreDB Studio image, pinned to a release. The image includes
Node.js and the bundled database providers. Remote databases must allow connections from
your app. AI features need a separately configured model provider.

Changing this preset does not upgrade an existing app. Before migrating a 1.3.0 app, back up
its store and keep its `JWT_SECRET`. Once 2.0.0 saves a database credential, 1.3.0 cannot read
that credential without restoring the backup. See the upstream
[storage upgrade instructions](https://github.com/libredb/libredb-studio/blob/2.0.0/docs/STORAGE.md#upgrading-to-envelope-v2).
