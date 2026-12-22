rest-server is a backup destination for [restic](https://restic.net/). Run the restic client
on the device you want to back up. It encrypts the backup before sending it to this server.

## Quick start

1. Run `htpasswd -nB backup` to create an authentication record. Choose a strong password when
   prompted.
2. Copy the entire `backup:…` output line into `REST_SERVER_HTPASSWD` on the deploy form, then
   deploy. Do not paste your plaintext password into the form.
3. In your restic client's environment, set `RESTIC_REST_USERNAME` to `backup` and
   `RESTIC_REST_PASSWORD` to the password you chose. Initialize the repository with
   `restic -r rest:https://YOUR-APP.nibrun.app/backups/ init`.

When restic asks for the repository password, choose a separate one and keep it safe. The
HTTP password controls access to the service; the repository password decrypts your backups.
Use the same repository URL to back up, list snapshots and restore.

Backups live on the persistent volume and survive redeploys. Keep another copy of anything
you cannot afford to lose.
