Owlee monitors uptime, publishes status pages, tracks errors, and collects cookieless web analytics.
This preset pins a pre-release build from Owlee's official container registry.

## Quick start

1. Click **Deploy on nibrun**. Generate a key with `openssl rand -base64 32` and enter it as
   `OWLEE_APP_KEY` in the deployment form. Keep the same key across redeploys and with your backups.
2. Once the app starts, open its **Logs** tab and follow the **Initial setup URL** to create your
   owner account. The link is private and expires after 30 minutes.
3. Switch the app to **Always on** for continuous monitoring. Scheduled checks pause while the app
   sleeps.

Owlee stores SQLite on your persistent volume. Its admin UI uses your nibrun HTTPS address by
default. If you move the admin UI to a custom domain, set `OWLEE_PUBLIC_ORIGIN` to that domain's
HTTPS origin.
