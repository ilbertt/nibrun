BugStage is a lightweight Git web server and discussion board for solo maintainers. It hosts
repositories, releases, and project discussions in one executable.

## Quick start

1. Click **Deploy on nibrun**. There is nothing to fill in.
2. Open the **Logs** tab and find the one-time PocketBase installer link. Replace the link's
   `http://0.0.0.0:8090` with your app's HTTPS URL, keeping the rest of the link. Open it and
   create your superuser. BugStage creates a maintainer account with the same credentials.
3. Open your app's main page, sign in as the maintainer, and create a project.

Accounts, repositories, and uploads stay in `data/pb_data` across redeploys.

## Git access

The web UI and read-only Git operations work over HTTPS. To clone a public repository, use
`https://<your-app>.nibrun.app/git/<project>/<repository>`.

**Git pushes are currently unavailable on nibrun.** BugStage only accepts pushes over SSH, and
nibrun does not expose a public SSH port for this preset. Requesting an extra public port
registers interest; it does not enable SSH. The SSH remote shown by BugStage is not reachable
from outside the app.

BugStage is experimental. Keep repositories small: upstream warns that Git operations on large
repositories can be slow and memory-intensive.
