Orbit brings tasks, collaborative docs, and team chat together in one workspace.

## Quick start

1. Click **Deploy on nibrun**. Generate a key with `openssl rand -base64 32` and enter it as
   `ORBIT_APP_KEY` in the deployment form. Keep a private copy of the key with your backups
   and use the same key when redeploying.
2. Once Orbit starts, open the app's **Logs** tab and follow the **setup URL** to create
   the root account. Keep this link private.
3. Create your first workspace and invite your team.

## Good to know

SQLite, attachments, and local backups live on the persistent volume. To use a custom
domain, set `ORBIT_PUBLIC_ORIGIN` to that domain's exact HTTPS origin and redeploy.
This preset exposes only the web app; it does not expose Orbit's inbound SMTP listener.
