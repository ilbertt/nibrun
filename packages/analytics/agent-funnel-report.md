# Connect your agent acquisition report

The joined report uses Umami 3.4.1’s shared `nibrun` website and committed nibrun database records. It does not create Umami reports or send server events as a browser. Native Umami funnels match `session_id`, which the collector derives from, among other inputs, the request IP and user agent. A remote agent does not inherit that session.

Run the report after both the homepage click and dashboard binding are live. It reads the existing databases; no acquisition schema or backfill is required. Use an explicit UTC rollout timestamp and exclusive cutoff:

```shell
# Set AGENT_FUNNEL_UMAMI_READ_URL and AGENT_FUNNEL_API_READ_URL to read-only connections.
bun run --filter @repo/analytics report:agent-funnels 2026-01-01T00:00:00Z 2026-01-08T00:00:00Z
```

The first timestamp above is an example, not a rollout date. The command outputs aggregate counts only. Do not copy database credentials into the command or persist result inputs. The read-only transactions select only event type, time, opaque click/browser/account keys, and committed outcome references.

- A browser binding requires the exact random CTA click ID **and** the existing browser Distinct ID. The report rejects clicks bound to conflicting accounts. Several eligible clicks for one outcome are resolved to the most recent, with a stable click ID tie-break.
- **Account creation:** use `auth.user.createdAt` only on a permanent row (`isAnonymous IS NOT TRUE`). In the supported OAuth flows, a new permanent owner from an anonymous session gets its own user row; returning sign-in and provider linking keep the original timestamp. These timestamps cannot identify an in-place conversion of an anonymous row.
- **First deploy:** account creation must follow the click within 60 minutes. Use the existing first `deployments.activated_at` per app, then the earliest app activation after the account was created, within another 60 minutes. A redeploy of an already activated app does not replace its first activation. Activation means the deployment entered the product's `running` lifecycle; an on-request instance may still be idle. If an audited deployment is missing from retained history, report the account separately as incomplete rather than guessing which deployment activated first. The binding can arrive after signup but must be present before the deployment outcome.
- **MCP app creation:** the first-party audit action must be `app.created` with `client = 'mcp'`. The click and confirmed account binding must precede the creation; the creation must fall within 60 minutes of the click. Returning accounts qualify. `deployment.requested`, including an MCP redeploy, and OAuth consent or authorization do not qualify. One click may yield multiple created apps, so clicks with a creation and app counts are separate.
- Tracked clicks that cannot be bound and committed outcomes without an eligible click are not guessed. Opt-outs, blocked tracking, separate browser profiles, and an already-authorized agent used without an observed sign-in or consent can all produce unmatched outcomes. Recent clicks have not had their full 60/120 minutes to convert at the cutoff; treat those counts as provisional.
