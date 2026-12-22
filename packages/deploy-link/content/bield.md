Bield monitors and manages devices on your Tailscale network. The dashboard is private to
that network; the public nibrun URL only serves a health check at `/health`.

## Quick start

1. In Tailscale, create a one-time, non-ephemeral [auth key](https://tailscale.com/kb/1085/auth-keys).
   Paste it into `TS_AUTHKEY` on the deploy form. If the key is tagged, also add `BIELD_ADMINS`
   to your Tailscale sign-in email.
2. Deploy, then find **bield** under **Machines** in the Tailscale admin console. If device
   approval is enabled, approve the new node there.
3. From a device connected to your tailnet, open `http://` followed by Bield's Tailscale IP.
   If your tailnet has MagicDNS and HTTPS certificates enabled, use the HTTPS `.ts.net` URL
   shown in Bield's logs instead.

On-demand apps sleep after five minutes without nibrun traffic. Tailnet traffic does not
wake the app; for a quick test, visit `/health` on your nibrun URL to wake it. Request
always-on for continuous monitoring and reliable dashboard access.

The Bield executable, database, and Tailscale node identity live on the persistent volume.
Redeploying the app keeps them. New Bield versions in the catalog apply to new apps; back up
your data before migrating to a newer version.
