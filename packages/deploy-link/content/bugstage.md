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
`https://<your-app>.nibrun.app/git/<project>/<repository>`. BugStage does not support Git pushes
over HTTPS.

To push, request an **extra public port** in your app's **Configuration**. Once nibrun enables
the paid port, replace the `--ssh=127.0.0.1:8022` startup argument with
`--ssh=0.0.0.0:<assigned-port>` and redeploy. Add your public SSH key in BugStage. Use the
public IPv4 address and assigned port in your remote, for example
`ssh://<public-ipv4>:<assigned-port>/<project>/<repository>`, instead of the default address
shown by BugStage.

BugStage is experimental. Keep repositories small: upstream warns that Git operations on large
repositories can be slow and memory-intensive.
