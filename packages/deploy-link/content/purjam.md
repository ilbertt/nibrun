PurJam is a collaborative whiteboard with sticky notes, task lists, a focus timer, and voice
chat. The preset uses SQLite and keeps your boards, accounts, and uploads on the persistent
volume. No external database is needed.

## Quick start

1. Click **Deploy on nibrun**.
2. Open the deployment logs and find the `setup token` line. Keep the token private.
3. Open your app's HTTPS URL and enter the token on the setup page to create the admin account.

If you switch to a custom domain, set `PUBLIC_URL` to that domain's full HTTPS URL. If you
enable Google sign-in, register that same URL with `/auth/google/callback` appended as the
redirect URI.

See the [PurJam documentation](https://github.com/boracomet/purjam#docker-and-hosting)
for optional email, sign-in, and storage settings.
