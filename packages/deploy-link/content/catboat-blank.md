CatBoat Blank is an invite-only starter for a small group. Ask an AI agent to build a shared
tool, preview its change against a copy of your SQLite store, and approve it when it’s ready
for everyone.

## Quick start

1. On the deploy form, set `ROOT_TOKEN` to a random secret of at least 32 letters and digits.
   To encrypt stored links, add a separate random `LINK_KEY` in the full deploy form before
   the first deploy and keep it for the life of the store.
2. Deploy, then open `/in/<your-root-token>` on your app URL to sign in as the owner. Keep
   that link private.
3. Give your MCP client the separate writer endpoint shown on the blank page. Try asking
   for a shared supper menu where each member can offer to bring a dish. Preview the change,
   then approve it and invite someone from the avatar menu.

## Running on nibrun

The preset imports pinned CatBoat source and runs it with the official Bun Linux binary.
The SQLite store and uploads stay on the persistent volume across restarts and redeploys.
Guest links and unauthenticated file downloads are off by default. Updating the preset
does not replace the source in an existing app’s volume.
