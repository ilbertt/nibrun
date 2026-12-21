CatBoat Café is a realtime demo built on SQLite. Front-of-house staff open orders, the kitchen
works through tickets, and customers can follow their own order from a private link.

## Quick start

1. On the deploy form, set `ROOT_TOKEN` to a random URL-safe secret of at least 32 characters.
2. Deploy, then open `/in/<your-root-token>` on your app URL. Keep that link private; it signs you in
   as the first staff member.
3. Add a dish, open an order, and invite a staff member with the **Kitchen** role. Open the kitchen
   invite and the customer's order link in separate browser sessions to watch live updates.

## Running on nibrun

The preset runs a pinned CatBoat source archive with the official Bun Linux binary. The source is
imported when the app is created. The SQLite database and uploads are stored separately on the same
persistent volume and survive redeploys.
