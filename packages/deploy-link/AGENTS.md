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
Derive GitHub and SquareSphere Forgejo release repositories and asset names from
the artifact whose release tag matches the preset version, preferring initial data when both match. Other
initial-data URLs, including commit-pinned source archives, stay fixed. If neither
artifact owns the preset version, leave the runtime and initial data alone.
Initial-data release updates preserve the separately pinned runtime binary and
checksum. A release archive used as both the binary and initial data updates both URLs
and the binary checksum together. Drizzle Gateway uses its published Linux x64 download page.
BugStage uses the latest stable release from its upstream default channel.
PocketBase uses the stable Linux amd64 download listed in its docs and the release's `checksums.txt`.
GitHub presets pinned to a stable release only follow stable releases. A prerelease pin
can advance to another prerelease or a stable release. The updater does not downgrade
comparable versions to newly published backports, and the chosen release must ship the expected artifact.
Keep rolling presets without checksums unpinned; they already follow upstream builds.
CatBoat's commit-pinned seeds and Netron's tagged source archive are updated manually.
OCI presets use a digest-pinned image with explicit startup paths. Update those pins manually.

The `update-deploy-presets` workflow runs daily at 06:23 UTC or on manual dispatch.
It uses the repository's `open-pr` action, with a branch derived from the target pins
so the same updates are proposed only once. It uses the built-in workflow token.
