PocketOne is a community fork of PocketBase that adds server-rendered pages, point-in-time
restore, and MCP to the database, auth, file storage, and admin UI. This preset pins an alpha
release; test it with a copy of your data before relying on it in production.

## Quick start

1. Click **Deploy on nibrun**, then open the app's **Logs** tab.
2. Find the first-run installer URL. Replace `http://0.0.0.0:8090` with your app's HTTPS URL,
   keeping the `/_/#/pbinstall/…` part intact. Keep this link private.
3. Open that link to create your superuser account. After setup, sign in at `/_/`.

## Bring your application files

The database, local uploads, and point-in-time restore files live under `data/pb_data/` and
survive redeploys. To bring application code on the first deploy, supply an archive under
**Advanced configuration → Initial data**. Put `pb_pages/`, `pb_public/`, `pb_hooks/`, and
`pb_migrations/` at the archive root for any of those features you use.

See the [PocketOne documentation](https://pocketone.dev/docs) for setup and extensions.
