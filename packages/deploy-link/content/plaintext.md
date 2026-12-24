Plaintext is a password manager with end-to-end encrypted vaults. The server stores its SQLite
database and backups on your persistent volume. Use a [Plaintext app](https://getplaintext.org/docs/apps/)
or the [CLI](https://getplaintext.org/docs/cli/) to access your vaults.

## Quick start

1. Click **Deploy on nibrun**. Generate a private setup code with `openssl rand -hex 32` and enter
   it as `PLAINTEXT_SETUP_CODE` in the deployment form.
2. In your Plaintext app, create an account using the deployment's HTTPS URL and enter the setup
   code when prompted. If you use `plaintext signup` instead, supply the setup code via `--invite`.
3. Keep your Plaintext Secret Key in a safe place outside the vault. The first account is the
   admin; additional users need an invite.

If you add a custom domain, list its full HTTPS URL in `PLAINTEXT_URL` before using it to sign in.
To keep both addresses working, list them separated by a comma. See the
[self-hosting guide](https://getplaintext.org/docs/self-hosting/) for backups and other settings.
