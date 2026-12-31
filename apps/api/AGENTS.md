# @repo/api

Control plane: auth, apps, artifacts, deployments, scheduling, and the agent
socket. Compiles to a single binary that also serves `@repo/dashboard`.

Owns the Postgres schema. Never connects to hosts — it pushes work down the
agent socket (see `@repo/protocol`).

A deployment's `host_id` names its execution host and cannot change after assignment.
It references `hosts.id`, a UUIDv7 assigned before the agent receives a session.
`hosts.origin_id` uniquely retains the agent's persisted registration identity. Every session
request must carry it. Legacy agents may present a saved canonical id; both resolve to the same host.
Moving an app creates a new deployment; its volume survives the execution it belonged to.

Host retirement is operator-owned through `hosts.retired_at`, separate from the agent-reported
health state. Status checks select the latest non-retired host report. Retired identities cannot
register or use sessions, submit reports, or receive new deployments, including sticky redeploys
and rollbacks. Retirement never moves an app's existing execution or volume to another host.
Deployment inserts lock the host row and reject retired assignments even when repository admission is bypassed.
A retirement timestamp is terminal and cannot be changed or cleared.

Desired host state includes the artifact digests for the current deployment and its immediate
predecessor for each app assigned to that host. Select them in the same repeatable-read snapshot as
the desired executions. This controls host-local cache retention and does not delete uploaded S3
objects or deployment history. Configuration-only redeployments may retain the same digest twice;
do not reach farther back merely to keep two distinct binaries.
`deployments.initiated_by` is required and defaults to `owner`; platform operations use `system.*` initiators.
GitHub and MCP provenance still represent owner deployments. Bind initiators in repository
queries through `DeploymentInitiator` rather than embedding SQL string literals.
Public deployments expose `initiatedBy`.
Keep host ownership on deployments rather than duplicating it on apps or placements.
`nibrun.app_hosts` derives each app's current host from its latest deployment, including
failed and stopped executions. Desired-state queries share one repeatable-read snapshot.
`nibrun.latest_app_deployments` owns that latest-execution selection. `deployments.host_id` is
not nullable: assign a host in the transaction that creates the deployment. Backfill existing
assignments before applying the constraint or enabling host-scoped reads.
Directory reads authorize the requested deployment but target the app's current execution,
because its filesystem outlives a release. Coalesce only within that execution and host.
Cron queries and new SQLite sessions target the current deployment's assigned host.
Established SQLite sessions retain their original host for cleanup after a handoff.

Bun + Elysia service.

`src/lib/api/` contains public resource schemas and their derived types. API-only defaults,
DNS record construction, redaction and log deduplication live in `src/lib/`.
Registry image artifacts have no uploaded object, byte size or original filename. Their digest,
repository and startup paths use the protocol's OCI schema. Image registration requires an owner
account. Image deployments use the ordinary host placement and rollback rules.
Shared static defaults come from `@repo/api-constants`; runtime-reference names, descriptions
and interpolation come from `@repo/protocol/runtime-values`. Derive from those sources rather
than copying values or adding an endpoint to expose them.
Internal consumers import the defining file directly (`#lib/api/app.ts`), never an API
schema/helper barrel. Only route types are exported through `@repo/api/types` for api-client.
Public consumers must use `@repo/api-client`, never API implementation files.
Public request and response types derive directly from Treaty.
Keep public models faithful to JSON: `publicSchema` from `@repo/typebox-extensions` preserves
runtime validation while exposing ordinary primitives to HTTP callers without internal TypeScript
brands. Controllers parse inputs into internal brands before calling services. Fix incomplete Treaty inference in these models;
never generate a separate client contract.

Application-independent TypeBox schema construction, branding and public type inference come
directly from `@repo/typebox-extensions`, never through protocol.

Reuse wire schemas from `@repo/protocol` where public responses carry the same values.
Public consumers derive those types from the exported Treaty client.
Shared environment validation and agent-produced tenant log records belong to protocol.
The agent may not import `@repo/api` or its subpaths; neither app imports the other app.

## Layering (keep strict)

Every feature is a repository, a service, and a controller. Do not collapse them.
CIMD's runtime transport callback is a standalone function in `src/lib/mcp/cimd-transport.ts`,
passed directly to Better Auth without repository or service wrappers.

Repository implementations end in `Repository`; their full and narrowed dependency
contracts end in `RepositoryContract` (`DeploymentLookupRepositoryContract`). Service
implementations end in `Service`; narrowed service contracts end in `ServiceContract`.
Controllers end in `Controller`.

- `src/repositories/` — every system outside this process, one repository per
  concern, each behind an abstract `Contract` a test can implement. SQL ones
  extend `Repository` (holds the `Bun.sql` client); an object store or an HTTP
  API is a repository too, and holds its own client. No business logic.
- `src/services/` — business logic, one service per concern, extends `Service`
  (gives `this.logger`). No SQL.
- `src/routes/` — one folder per endpoint holding `controller.ts` (a single
  Elysia route) + `model.ts` (TypeBox schemas). No business logic, no SQL.

Every statement touching a tenant row takes an `ownerId` and scopes on it in the
`WHERE` clause. Never filter by owner after the row comes back.

GitHub OIDC authentication starts without an account owner id. Its bootstrap read may resolve
only a live app's trusted workflow and owner from the app id and verified repository claim.
The service must match the full trust rule before issuing a grant. Every grant write and
subsequent authenticated lookup takes the resolved owner id and scopes SQL on it.

Deleting an object from a bucket and deleting the row naming it cannot be one
transaction, so the row goes **last**: a row removed first leaves bytes nothing
names, while an object removed first leaves work the next pass finds and repeats.
Work spanning the two is driven off a relation saying what is still outstanding
— `nibrun.purgeable_apps` — rather than off the event that created it, which is
what makes retrying the same code path as doing it the first time.

Controllers call services; services call repositories. Never skip a layer — a
controller must not touch a repository, and Biome fails the build on the import
that tries. Wire the graph once in `src/services/plugins.ts` and expose each
service via an Elysia `.decorate` plugin.

## Routes

The `src/routes/` tree must mirror the served URL path, so the layout reads as
the API surface: `GET /api/health` → `src/routes/api/health/`. Dynamic segments
are folders named for what they identify — `[appId]`, never `[id]` (`:` is not
portable across filesystems). A schema shared by sibling routes lives in the
parent folder's `model.ts`.

`RoutePrefix` is the only prefix an Elysia instance may be constructed with, and
`ApiController` / `InternalController` are the only two that do. Every other
controller mounts flat on one of them and writes its whole path below that
prefix on each handler — `.get('/apps/:appId/artifacts', …)` — which is what
lets Elysia name and type `params`. That path also names the controller:
`AppsAppIdArtifactsController`, unique where the folder name alone would not be.

MCP code belongs in `src/lib/mcp/`: one tool registration per file in `tools/`,
shared helpers in `tools/shared/`. Derive tool schemas from existing API models.
Register tools through `tools/shared/register-tool.ts`. MCP inputs must not accept environment
values; users configure credentials directly in the dashboard.
Follow MCP specifications and MCP-owned extensions. Optional client file binding belongs at the
tool boundary; keep services client-neutral.

Keep MCP and discovery routes out of OpenAPI. Leave protocol and OAuth behavior
to the official SDK and Better Auth. Keep the CIMD transport close to its linked upstream source.

## Tests

`tests/` mirrors the layering rather than the source tree —
`tests/{controllers,services,lib}/<name>.test.ts`, reached through the `#tests/*`
mapping. Fixtures shared across groups live in `tests/support/`, those shared
within one group in `tests/<group>/support/`.

A controller test takes its app from `tests/controllers/support/api.ts`, the only
place `#app.ts` may be imported: the api reads its configuration when the service
graph is constructed, so an earlier import would pin the wrong environment.

## Database

Raw SQL via `Bun.sql` (`src/db/client.ts`), no ORM. Always schema-qualify
(`nibrun.*`).

Call `setOperationContext` on the transaction that performs an audited API write.
Postgres triggers record the client and the affected row. An app patch also supplies
its config action on the final app update so environment edits and mixed edits each
emit one event. HTTP callers can report `dashboard` or `cli` for attribution.
MCP tools and platform jobs supply their own client. Operators can label a manual
transaction with `SET LOCAL nibrun.operation_client = 'system'`. Authorization uses
the authenticated caller.

Paid-request values live in feature-specific columns, such as `requested_apps_amount`.
Each column's `CHECK` requires a valid, non-null value for its matching `request_type`
and `NULL` for every other type. Apply the same rule when adding paid-request types.

Polar owns commercial exceptions. `polar_benefits` is a replaceable snapshot, not an
operator grant table. Use the registered owner's ID as the customer's external ID.
Enable `benefits:read`, subscription webhooks and `customer.state_changed`. The
2027-01 grant client reads manual individual feature flags; checkout and subscription
reads stay on 2026-10. Set integer metadata on the benefit, not on the customer:
`extra_apps`, `extra_always_on`, `extra_memory_mib` (multiples of 256), or
`extra_custom_domains` (additional hostnames per app). Each benefit ID counts once.
Plain Free needs no Polar customer or subscription. Set `POLAR_FREE_PRODUCT_ID` to
enable paid extras on Free. Every product uses one base unit ($0 on Free), plus
one unit per purchased always-on slot or 256 MiB. Each `extra_apps` slot lets one more
app be awake at once. Free uses that same limit for creation. Paid plans allow unlimited
apps and add extra always-on slots to their awake limit.

Deploy 0103 first and reconcile Polar before retiring the legacy columns. Review
zero-app blocks separately. A per-app domain exception cannot be silently converted
to an account-wide benefit. Resolve it explicitly before cutover. No automatic backfill.
Existing hostname claims survive reductions; failed and pending claims count too.
Profile locks serialize allocation, resume and billing updates. Older apps take
priority. Suspended apps retain reservations, deleting apps do not. Extra RAM is
the larger of saved and deployed memory above the base. Change `config.memoryMib`
with an app PATCH and redeploy to apply it. Rollback preserves the saved memory.
An app over the new RAM allowance stays suspended until resized or covered again.

`GET /api/billing` reports `recoveryStatus` separately from effective access.
`past_due` and `paused` owners keep Free limits plus independent grants. Send
them to the owner-scoped billing portal rather than starting another checkout.
Paid capacity returns only after a confirmed subscription refresh.

`GET /api/billing` returns the owner's current subscription, extra purchases, limits
and recurring subtotal. Send `PATCH /api/billing` a JSON body with `preview: true`
and the proposed `planId` or partial `addOns`. Omitted values stay unchanged. For
an existing subscription, confirm the same changes with the returned `expected`
and `monthlyUsd` instead of `preview`. The subtotal excludes tax, discounts and
proration. If `checkoutRequired` is true, use checkout for the initial purchase.
Change plans and billable quantity separately. The API never accepts a query flag.

To exercise paid add-ons, use a dedicated Polar sandbox and the disposable test
Postgres instance (never alongside the API test suite). Set `POLAR_SANDBOX_ACCESS_TOKEN`,
`POLAR_SANDBOX_HOBBY_PRODUCT_ID`, `POLAR_SANDBOX_PRO_PRODUCT_ID` and
`POLAR_SANDBOX_WEBHOOK_SECRET`. From `apps/api`, run `bun scripts/sandbox-billing.ts hobby`
or pass `pro`. For `free`, also set `POLAR_SANDBOX_FREE_PRODUCT_ID` to a sandbox
product with the $0 base unit. Removing its last extra schedules cancellation
instead of renewing at $0. Use a fresh sandbox customer. The exercise refreshes directly from Polar,
checks an increase, a decrease and end-of-period cancellation, then revokes the test
subscription. Signed webhook delivery is covered separately in `tests/repositories/polar-events.test.ts`.

Migrations are ordered `src/db/migrations/NNNN_*.sql`, applied on startup by
`src/db/migrate.ts`. Add one by dropping in the next-numbered file. The runner's
ledger lives in the `api_migrations` schema — never put app tables there.

Upgrade Better Auth and its plugins together with exact versions. Generate its schema with the
matching `auth` CLI and `scripts/auth-schema.ts`, compare it with the complete migration history,
and follow upstream cleanup instructions for obsolete constraints the generator does not remove.
Run the real GitHub callback against migrated Postgres, covering new accounts, returning accounts
and anonymous account linking. Memory-adapter auth tests do not establish schema compatibility.
Keep Better Auth's tables, columns, constraints, and indexes aligned with its generated schema.
The nibrun-owned `add_profile` trigger on `auth.user` is intentionally outside that schema.

**Migrations are schema-only. Never query or manipulate application data during
migration, even for read-only checks in `DO` blocks.** Put one-off operator SQL
in the PR description, not in the repository. Never run it at startup.

Every table carries a `created_at timestamptz GENERATED ALWAYS AS
(uuid_extract_timestamp(id)) VIRTUAL` and an `updated_at timestamptz NOT NULL
DEFAULT now()`, with a `BEFORE UPDATE` trigger running `nibrun.set_updated_at()`
to keep `updated_at` current. An append-only table has neither: it takes a
`BEFORE UPDATE OR DELETE` trigger running `nibrun.refuse_write()` instead, so
rows other tables point at cannot be rewritten under them.

Postgres reports a `GENERATED` column as nullable, so each `created_at` also needs
a `COMMENT ON COLUMN` whose text carries a `@notNull` marker for `bun-sqlgen` to
type it as always present — declared once in the same migration rather than per
query:

```
Derived from the uuidv7 id; the moment the row was created. @notNull
```

A view's columns inherit the `@type` and the prose of the base column each one
passes through, so never restate either on the view. Nullability is what does not
carry: the catalog knows nothing of the view's own `WHERE`, so a column the view
filters to non-null takes a `@notNull` comment of its own — on the view column,
not as a pragma in every query that selects it.

Row types are generated by `@ilbertt/bun-sqlgen` into `src/db/queries.gen.ts`
— never hand-write them. Name each query on the `sql` tag
(`` this.sql.SelectHealthPing`…` ``) and read its row type from the generated
`Queries` registry. Run `bun codegen:sql` after changing a query or migration and
commit the result; `bun check:types` fails when it is stale.

The same file exports a `schema` value naming every relation, column, index and
constraint in the `nibrun` schema, selected by `dbSchemas` in `sqlgen.config.ts`.
Code that has to name one — matching a unique violation against the index it came
from — reads it from there, so a rename in a migration breaks the build instead
of the behaviour.

## Listeners

The public TCP listener mounts the API and root controllers. Only the Unix socket
at `AGENT_SOCKET` serves the internal controller. Leave it unset for public-only
local development. Use a dedicated directory with one API process as its sole writer
so startup can remove a socket left behind by a crash.

`BILLING_METRICS_PORT` enables a separate `GET /metrics` listener. Leave it
unset outside Compose. Never publish the port or proxy it through Caddy.
The listener is unauthenticated: every service on the shared Compose network
can reach it, not just Prometheus. Keep owner, customer, subscription and event
identifiers out of metric names, labels and error responses.

Each scrape reads aggregate billing state from Postgres when Polar is enabled.
Database errors return 503 rather than zero counts. Webhook failures and the
last complete reconciliation time are process-local and reset on API restart.
