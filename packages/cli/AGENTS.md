# @repo/cli

`nib`, the CLI owners drive nibrun with. Built on [parsh](https://github.com/ilbertt/parsh):
the layout under `src/commands/` is the command tree.

- **Adding, renaming or moving a command means running `bun run generate`.** The
  generated `src/command-tree.gen.ts` is what types every handler's `ctx`, and it
  is committed. Editing an existing command's body does not need it.
- `--help` loads every command it lists, so a heavy top-level import is paid on
  every help invocation. Not worth avoiding at this size; move imports into the
  handler once the tree is big enough to feel it.
- `NIBRUN_API_URL` is read through `@parshjs/env` inside `createCli`'s context
  factory, never `process.env`. Handlers ask for the ready client as
  `ctx.context.api`.
- `nib login` is the device-authorization flow: the CLI shows a code, the owner
  approves it on the dashboard's `/device`, and the token that comes back is
  written by `@parshjs/files` to `~/.config/nib/credentials.json`. It is stored
  with the api that issued it, because it authenticates against no other.
- A flag several commands share is declared once on their parent with
  `forwardToChildren: true` and read as `parents['<path>'].options`, never
  redeclared per child. The parent is then a group: no handler, so `nib apps`
  lists what is under it, and the flag stays optional — a required one would make
  that listing an error. parsh spells a flag exactly as its key, so `--app` is
  the key `'app'` — and a flag two unrelated commands both take is a
  `SHARED_OPTIONS` entry in `src/config.ts`, holding that name and the
  declaration it points at, so neither half can drift. A site writes
  `[SHARED_OPTIONS.x.name]: { ...SHARED_OPTIONS.x.option, … }` and adds only
  what differs there — whether it forwards, and a description where the same
  value means a different thing per command. `defineCommand` infers its options
  through a `const` type parameter, so the key and the spread both survive as
  literals and `parents['<path>'].options` stays typed. The `satisfies` on
  `SHARED_OPTIONS` is what makes a mistyped field an error where it is written
  rather than an overload failure at every command taking it.
- **A flag every command takes lives on the root command**, `src/commands/_root.ts`,
  forwarded like any other and read as `rootOptions`. `--json` is the one there is:
  it is what decides which surface a command's answer reaches.
- **What a command answers with is declared once**, as an `Output` — a zod schema and a
  renderer over that same value — beside the code that produces it, so the two spellings
  of `apps files ls` share one and the layout helpers stay testable on their own. `--json`
  prints the schema's parse of the value, one line per value, and the renderer never runs;
  without it the renderer is the only thing that says anything. A field reaches both
  surfaces or neither, which is the whole point. A handler builds `createOutput` from
  `rootOptions.json` and gets back `emit`, the `ui`, whether there is anybody to put a
  question to, and an `aside` print that moves to stderr under `--json` so nothing said in
  passing corrupts the payload. This is a stopgap for parsh's own `output` and
  `renderOutput` — ilbertt/parsh#8 — so keep an output a schema and a pure renderer, and
  migrating is moving the pair onto `defineCommand`.
- A positional is a path segment, so a command taking one lives at
  `commands/<…>/[name].ts` and its path string ends in `[name]`. Leaving it out
  prints the parent's usage rather than a missing-argument error, because the
  walk stops at the node above the param — that listing is the only place the
  command's description is read, so it has to say what the value is for.
- An **optional** positional is that node given a command of its own:
  `commands/apps/files/ls.ts` beside `commands/apps/files/ls/[path].ts` makes
  `nib apps files ls` and `nib apps files ls <path>` two commands, and the walk
  picks whichever the positional it was handed reaches. There is no other
  spelling — a param is how routing gets there, so a command reached without one
  is a different command. Flags they share go on the `ls` node with
  `forwardToChildren: true`.
- **`options` is required by `defineCommand` even when a command has none.**
  Omitting it matches the alias overload instead, whose errors talk about
  `undefined` and never mention options. `options: {}` is the fix.
- **The client is built even when there is no token**, so `nib login` — a
  command like any other — can run at all. What stops an unauthenticated
  request is `requireSignedIn` in a `beforeHandler`. A new command that talks to
  the api needs that line, or its failure is a bare 401.
- `nib paid-request --type apps` records the owner's requested total app count (1–100),
  replacing their previous request. It prompts in a terminal; scripts and `--json`
  require `--requested-apps-amount`. A strict options variant for each type requires
  its own fields and rejects fields belonging to other types. App-limit refusals
  point to this command.
- `nib paid-request --type always-on --app <name-or-slug>`, `--type custom-domain`, and `--type custom-bucket`
  record interest for the selected app without enabling the feature or charging.
  `--type extra-public-port` records the requested total extra TCP/UDP ports for the app.
  It prompts for the total in a terminal; scripts require `--requested-ports-amount`.
  Deploy and update commands cannot configure extra ports; existing enabled ports are preserved.
  These use the shared app selector: a terminal can choose an app, while scripts and
  `--json` require `--app`. Their JSON results include the request type and app ID.
- `nib paid-request --type resources --app <name-or-slug>` uses the same app-scoped
  flow with `--requested-vcpu-count`, `--requested-memory-mib`, and
  `--requested-volume-gib`. Amounts are desired totals; omitted resources keep their
  current allocation. A terminal prompts for all three with current values as defaults
  when no amount flags are given. Scripts require at least one amount flag.
  The request records the totals without resizing or charging.
- `nib run <binary> --github-trusted-oidc --app-id <id>` deploys an existing app
  from GitHub Actions with `id-token: write`. It obtains temporary credentials in
  memory and uses only the artifact and deployment endpoints. It
  returns the app and deployment IDs, without changing app configuration or waiting
  for readiness. Both flags are hidden from public help.
- `nib apps github-workflows show/set/remove` manages the app’s one trusted GitHub
  Actions workflow through normal owner login and the parent `--app` selector.
  `set` replaces the complete configuration: repository and workflow filename
  are required; omitted or blank environment removes that restriction.
  `remove` requires a typed confirmation in a terminal or `--yes` in scripts.
- GitHub OIDC uses its documented HTTP request so workflow commands can go to
  stderr and `--json` stays parseable, including when stdout is captured.
- The factory is where a missing variable or unreadable credential is noticed,
  and parsh resolves it outside its own error handling — hence the `try` around
  `cli.main()`. Remove it and those print a stack trace instead of one line.
- `nib run "registry/repository@sha256:digest args" --image --program /absolute/path`
  uses a public Linux amd64 OCI image. `--working-directory` defaults to `/app`.
  Image startup paths belong to the artifact; arguments, port and environment use the existing
  app configuration flow. In GitHub Actions, add `--github-trusted-oidc --app-id <id>`
  and pass the image reference alone as the positional. The deployment uses the app's saved arguments.
- A tenant binary and its arguments arrive as one quoted positional, split by
  `src/lib/command-line.ts`. parsh cannot tell a trailing `--verbose` meant for
  the tenant from one meant for us, so quoting is what says which — never add a
  bare variadic and never reintroduce a `--` separator.
- Prompting is gated on both ends of the pipe being a terminal
  (`isInteractive()`). A command must work without one: whatever the flags left
  open still needs a default. `ctx.print` stays the plain-output path, clack the
  interactive one — see `src/lib/ui.ts`.
- **A command under `apps` reached without `--app` asks which one**, through
  `selectApp` in `src/lib/apps.ts` so that the question is one question wherever
  it is asked. An app is not something that can be defaulted to, so without a
  terminal to ask at that is where the flag is demanded instead. `apps list` is
  the exception and the reason the rule is not enforced anywhere central: it
  lists the apps themselves, so asking which one would be circular.
- **A command that destroys something is the exception**, because the only
  default it could take is the destruction. Without a terminal it is refused
  rather than answered on the owner's behalf, so `--yes` is the one way to mean
  it from a script — and that is why `--yes` lives on such a command rather than
  anywhere shared. The terminal question is a typed phrase, not a y/n, which is
  answered by the muscle that answers every other one — see `src/lib/delete.ts`.
- **`nib serve` runs only inside a guest**, being the thing being hosted rather
  than the thing that deploys it: it takes nothing from the cli context — the
  two guest variables are declared in the command — and refuses anywhere the
  guest set no `NIBRUN_HTTP_PORT` rather than picking a port nothing probes.
  `cli.main()` exits the moment a handler returns, so serving has to *be* the
  handler — that is what `untilStopped` is for.
- Run it with `bun run --filter @repo/cli nib …`. A package script runs from the
  package directory, so relative paths resolve against `packages/cli` rather than
  the caller's shell — pass absolute ones until the CLI ships as a real `bin`.
- `bun run build` compiles one binary per released platform into `dist/`, named
  `nib-<os>-<arch>` (`.exe` on Windows), and a `checksums.txt` over them. Both names are what a
  release asset is downloaded as, so renaming either breaks whatever already
  points at the old one.
- **CLI releases use `cli-vYEAR.MONTH.BUILD`** (for example, `cli-v2026.9.0`).
  The UTC month is unpadded. Each month starts at build 0 and advances from
  the highest stable CLI tag for that month. The `prepare-cli-release`
  workflow opens a PR bumping `version` and regenerating `CHANGELOG.md`; pushing
  the tag that PR names is what builds the binaries and cuts the release.
  `cliff.toml` scopes both to commits touching this package, which is why the
  release commit has to touch it — a tag outside that filter is not a release.
- **On Windows, install and update by downloading the executable from the release.**
  On macOS and Linux, **`nib upgrade` runs `install.sh`**, fetched from nibrun.com and piped to `sh`
  exactly as the documented `curl … | sh` pipes it — `apps/www/public/install.sh`
  is a symlink to this package's copy, so the two are one file. Which release is
  newest, the checksum and the rename into place are all the script's and are not
  written a second time in TypeScript; what the command decides is the one thing
  the script cannot know — which nib is running, handed over as
  `NIB_INSTALL_DIR`. Fetched rather than compiled in, because the nib running an
  upgrade is by definition the old one: a fix to the script then reaches every nib
  ever shipped.
