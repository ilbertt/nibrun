# @repo/deploy-link

`src/presets.ts` owns the deploy catalog and its version, binary URL, checksum and OCI image pins.
Keep preset maintenance in `scripts/update-presets.ts` and its helpers. Import the
catalog instead of maintaining a separate list of release sources or asset names.
Use TypeScript 7's `typescript/unstable/async` API and `typescript/unstable/ast`
for source parsing. Parse with an isolated virtual filesystem and close the native
compiler process in `finally`.

Run `bun run --filter @repo/deploy-link update:presets` from the repository root to
update the pins. The updater has no command-line options.
The script runs `bun fix:codestyle` after writing updates and exits with an error
if an upstream check or formatting fails.
Derive GitHub release repositories and asset names from the artifact whose release
tag matches the preset version, preferring initial data when both match. Other
initial-data URLs, including commit-pinned source archives, stay fixed. If neither
artifact owns the preset version, leave the runtime and initial data alone.
Initial-data release updates preserve the separately pinned runtime binary and
checksum. A release archive used as both the binary and initial data updates both URLs
and the binary checksum together. Drizzle Gateway uses its published Linux x64 download page.
Keep rolling presets without checksums unpinned; they already follow upstream builds.
OCI presets use a digest-pinned image with explicit startup paths. Update those pins manually.

Gitly has no upstream release artifact. Build `images/gitly/Dockerfile` for
`linux/amd64` with the Gitly checkout named in the Dockerfile as its build
context. Test the image's default entrypoint for local administrator setup and
`/app/nibrun-start` for deployment with the resulting data. The latter must
reject a database without an enabled administrator. Pin the digest of the
publicly pullable amd64 manifest, not the local Docker image ID.

The `update-deploy-presets` workflow runs daily at 06:23 UTC or on manual dispatch.
It uses the repository's `open-pr` action, with a branch derived from the target pins
so the same updates are proposed only once. It uses the built-in workflow token.
