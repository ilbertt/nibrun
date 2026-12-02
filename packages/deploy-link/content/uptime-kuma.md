Uptime Kuma monitors websites and services, sends alerts when their status changes, and publishes
status pages you can share.

## Quick start

1. Click **Deploy on nibrun** and open your app URL when it’s ready.
2. Choose **SQLite** and create your administrator account.
3. Add an **HTTP(s)** monitor and enter the URL you want to check.

The preset uses the upstream slim rootless image. SQLite stores monitors and history on your
persistent volume. Background checks pause when the app sleeps, so continuous monitoring
requires **Always on**.
