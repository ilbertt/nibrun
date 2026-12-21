Squaresphere is a webmail client for an existing IMAP and SMTP email stack, with calendar and
contacts through CalDAV and CardDAV. It stores sessions, settings and caches in SQLite. See the
[configuration reference](https://github.com/lourencovales/squaresphere/blob/v2.0/docs/configuration.md)
for mail server and DAV settings.

## Quick start

1. Run `openssl rand -base64 32` and paste the result into `SQUARESPHERE_SESSION_ENCRYPTION_KEY` on
   the deploy form. Save it securely and reuse it on redeploys.
2. Set `SQUARESPHERE_IMAP_HOST` and `SQUARESPHERE_SMTP_HOST` to your mail server. IMAP defaults to
   port 993 with implicit TLS and SMTP to port 587 with STARTTLS; override their respective
   `SQUARESPHERE_*_PORT` and `SQUARESPHERE_*_TLS_MODE` variables if your server differs.
3. Click **Deploy on nibrun**, then open the app URL and sign in with your IMAP credentials.

The preset stores the SQLite database on your persistent volume and configures the public URL and
HTTP listener from nibrun's runtime values. Squaresphere does not include an IMAP or SMTP server.
