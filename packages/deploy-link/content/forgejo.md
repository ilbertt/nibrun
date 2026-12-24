Forgejo is a self-hosted Git forge for repositories, issues, pull requests, and releases.
See the [Forgejo docs](https://forgejo.org/docs/latest/) for more.

## Quick start

1. Click **Deploy on nibrun**. The first boot downloads and checks the pinned Forgejo release.
2. Open the app URL as soon as it is ready. Keep SQLite and the prefilled paths. Expand
   **Administrator Account Settings**, create your administrator, and complete the installation
   before sharing the URL. The installer is reachable until setup is complete.
3. Create a repository and use its **HTTPS** URL to clone and push.

## Good to know

Forgejo keeps its SQLite database, settings, and repositories on the persistent volume. Git over
SSH is disabled in this preset, and public sign-ups are off by default. This setup is intended for
small repositories and light use.
