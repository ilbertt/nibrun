# Changelog

All notable changes to `nib` are documented in this file.

## [2026.12.1]

### 🚀 Features

- *(domains)* Enforce per-app quotas for custom domains (#1387)
- *(api)* Accept app-scoped custom domain requests (#1386)
- Link to the public status page (#1374)

### 🐛 Bug Fixes

- *(seo)* Index the public deploy page and exclude dashboard screens (#1385)

## [2026.12.0]

### 🚀 Features

- *(cli)* Use monthly build numbers for releases (#1367)
- *(cli)* Deploy OCI images with GitHub OIDC (#1363)
- *(dashboard)* Deploy public OCI images (#1251)
- *(cli)* Deploy public OCI images with explicit startup paths (#1248)
- *(agent)* Package OCI image exports (#1342)
- *(api)* Register public OCI image artifacts (#1360)
- *(mcp)* Publish server card and browser setup instructions (#1351)
- *(api)* Improve MCP discovery and tool documentation (#1350)
- *(auth)* Add Google sign-in (#1341)
- *(agent)* Boot digest-pinned OCI image layers (#1246)
- *(cli)* Configure custom bucket storage (#1328)
- *(api)* Accept customer buckets on app creation and update (#1325)
- *(mcp)* Update runtime settings on deployed apps (#1321)

### 🐛 Bug Fixes

- *(dashboard)* Show deployed startup details for every app type (#1362)

### 📚 Documentation

- *(api)* Clarify MCP tool inputs and deployment results (#1357)

## [2026.11.25-1]

### 🚀 Features

- *(api)* Identify dashboard and CLI requests (#1313)

### 🚜 Refactor

- *(runtime)* Keep only the nibrunner SQLite reader (#1295)

## [2026.11.19-3]

### 🚀 Features

- Require an access change before removing the last custom domain (#1282)
- Require a custom domain for the Cloudflare Access header (#1281)

## [2026.11.19-2]

### 🚀 Features

- *(cli)* Configure deployment access with JWT flags (#1274)

## [2026.11.19-1]

### 🚀 Features

- *(api)* [**breaking**] Snapshot access policies in deployment configs (#1261)
- *(db)* Store app access policies in typed columns (#1258)
- *(agent)* Enforce JWT access on desired instances (#1257)
- Require paid requests for new extra public ports (#1237)
- *(infra)* Prepare nibrunner export publishing (#1179)
- *(agent)* Connect to deployment-fenced guest services (#1172)
- *(api)* Register hosts and pin deployment ownership (#1046)
- Add paid resource requests (#1045)

### 🐛 Bug Fixes

- *(agent)* Bound local deployment artifact retention (#1252)
- *(agent)* Share filesystem socket with host deployment (#1105)
- *(deps)* Update vulnerable Bun-managed dependencies (#1101)

### 🚜 Refactor

- Share HTTPS URL schemas (#1264)

## [2026.10.27-1]

### 🚀 Features

- Collect app always-on paid requests (#1029)
- *(api)* Add migration status and cancellation to app state (#1026)

## [2026.10.26-1]

### 🚀 Features

- *(cli)* Request custom bucket storage (#1015)
- *(dashboard)* Request custom bucket storage (#1013)
- *(agent)* Activate ZeroFS for configured app volumes (#991)
- *(plugin)* Add submission review cases (#979)
- *(protocol)* Add optional volume storage configuration (#982)
- *(www)* Add support, privacy, and terms pages (#957)
- *(agent)* Render per-app ZeroFS storage configurations (#963)
- *(cli)* Add paid-request command and app limit hint (#961)
- *(api)* Collect paid app requests (#959)

## [2026.10.19-1]

### 🚜 Refactor

- Extract shared app presentation helpers (#942)

## [2026.10.14-2]

### 🐛 Bug Fixes

- *(cli)* Explain GitHub deployment failures by stage (#924)
- *(deploy)* Trust GitHub workflows across branches and tags (#921)

## [2026.10.14-1]

### 🚀 Features

- *(cli)* Manage trusted GitHub workflows (#914)
- *(cli)* Deploy with trusted GitHub OIDC (#908)
- *(api)* Exchange trusted GitHub proofs for deployment credentials (#859)

### 🐛 Bug Fixes

- *(cli)* Normalize installer version formats (#915)

### 🚜 Refactor

- *(app-operations)* Share GitHub workflow operations (#916)
- *(cli)* Remove obsolete deploy action package (#909)

### 📦 Build & Dependencies

- *(cli)* Bump parsh core to 0.0.11 (#910)

## [2026.10.13-1]

### 🚀 Features

- *(cli)* Accept remote initial-data archives (#876)
- *(app-operations)* Deploy with remote initial-data archives (#875)
- *(api)* Fetch remote archives for initial data (#870)

### 🐛 Bug Fixes

- *(filesystem)* Wake idle apps for file queries (#821)

## [2026.10.8-1]

### 🚀 Features

- *(cli)* Query saved SQLite connections (#801)
- *(cli)* Remove saved SQLite connections (#800)
- *(cli)* Create saved SQLite connections (#799)
- *(cli)* List saved SQLite connections (#798)
- *(protocol)* Define live SQLite query exchanges (#735)

### 🐛 Bug Fixes

- *(api-client)* Summarize HTML error responses (#793)

### 🚜 Refactor

- *(sqlite)* Relay Hrana pipelines through scoped sessions (#761)
- *(sqlite)* Share the SQLite error message limit (#756)

## [2026.10.6-1]

### 🚀 Features

- *(domains)* Show DNS checks and agent setup prompt (#697)

### 🐛 Bug Fixes

- *(domains)* Guide apex DNS provider changes (#718)
- *(domains)* Keep DNS checks fresh (#705)

### 🚜 Refactor

- *(protocol)* Scope package to API-agent communication (#733)
- *(domains)* Share DNS record definitions (#698)

### ⚙️ Miscellaneous Tasks

- Read Bun and Node versions from package.json (#725)

## [2026.10.1-2]

### 🚀 Features

- *(dashboard)* Show estimated next cron execution (#694)
- *(cli)* Show cron job IDs in logs (#690)

## [2026.10.1-1]

### 🚀 Features

- *(cli)* List registered cron jobs (#685)
- *(protocol)* Define realtime cron listing queries (#674)
- *(logs)* Preserve cron job and run identities (#659)
- *(cron)* Parse and persist tenant crontabs (#655)
- *(agent)* Persist deployment-scoped cron registrations (#652)
- *(cron)* Define job contracts and Bun schedule validation (#651)

## [2026.9.29-1]

### 🚀 Features

- *(cli)* Reuse unchanged local artifacts (#643)
- *(cli)* [**breaking**] Make log following opt-in (#638)

### 🐛 Bug Fixes

- *(runtime)* Require complete braced environment references (#647)
- *(cli)* Explain current and persistent PATH setup (#644)

### 📚 Documentation

- Explain when app background work stops (#639)
- Clarify the custom-domain pricing policy (#645)

## [2026.9.17-1]

### 🚀 Features

- A stranger's app is kept for fifteen minutes, and the dashboard quotes the number (#594)

## [2026.9.14-2]

### 🚀 Features

- *(cli)* The api is asked about an app by its id, and `--app` is resolved to one first (#584)

## [2026.9.14-1]

### 🚀 Features

- *(dashboard)* An app is shown by its name, and renamed beside it (#576)
- *(cli)* Nib apps update --name calls an app something else (#575)
- *(cli)* An app is named by the name its owner gave it (#574)
- *(api)* An app keeps the name its owner gave it (#572)
- Adding a domain again says what it did, and a waiting one can be added again from its row (#570)
- A pending domain shows the edge's own words under the records to place (#565)
- *(dashboard)* Show app URLs in the apps table (#553)

## [2026.9.11-1]

### 🚀 Features

- *(www)* The site header points agents at llms.txt (#542)

## [2026.9.7-2]

### 🚀 Features

- *(cli)* A folder of files is something nib can serve on nibrun (#528)

### 🚜 Refactor

- *(cli)* Drop a comment the code already made (#529)

## [2026.9.7-1]

### 🚀 Features

- *(agent)* An app's data can be created from a zip as well as a tarball (#524)
- *(dashboard)* An app can be created holding the data its owner uploads (#518)

### 📚 Documentation

- *(skills)* The deployment skill opens on the path a first deploy takes (#525)

## [2026.9.6-1]

### 🚀 Features

- *(cli)* Nib run can say what folder an app's data starts as (#512)
- *(api)* An owner can upload an archive an app can be given as its data (#502)
- *(protocol)* A desired volume can name the archive it is created from (#500)

### 🐛 Bug Fixes

- *(cli)* An export starts a partial over rather than writing into the one a killed run left (#482)
- *(cli)* The port prompt asks for a whole number above zero and means it (#485)
- *(cli)* A backslash inside double quotes is an escape only where a shell would make it one (#483)

### 🚜 Refactor

- Constants two workspaces share live in one package (#463)

### 📦 Build & Dependencies

- *(deps)* Every dependency moves to the head of its range, and the audit comes back empty (#508)

## [2026.9.3-1]

### ⚡ Performance

- *(protocol)* A host asks for its desired state four times a second (#458)

## [2026.8.31-3]

### 🚀 Features

- *(api)* A new app waits for its first request (#424)
- *(api)* An owner can see how their app comes up (#422)

### 🚜 Refactor

- *(app-operations)* An app between requests is idle, in that word (#423)

## [2026.8.31-2]

### 🚀 Features

- *(cli)* A command answers with a typed value, and --json prints it (#419)
- *(cli)* Nib upgrade runs the install against the nib that ran it (#415)
- *(agent)* An app can wait for a request instead of running (#390)

## [2026.8.31-1]

### 🚀 Features

- *(www)* Sharkord is a deploy the app already knows how to configure (#384)
- A deploy link may say what the binary should hash to (#382)
- *(cli)* Nib apps status says how much of the machine an app is using (#371)

### 🚜 Refactor

- Tests sit beside src, never inside it (#396)
- *(protocol)* The default volume size moves next to the volume it sizes (#380)

## [2026.8.29-1]

### 🚀 Features

- An app says what cpu and memory it is spending (#364)
- An app says how much of its volume it is using (#333)
- *(cli)* A release publishes its checksums, and the install checks against them (#360)

## [2026.8.28-2]

### 🚀 Features

- *(cli)* Nib run takes a url where it takes a path (#349)
- *(api)* A binary may be fetched from a url instead of uploaded (#347)
- An owner sees where their app answers on its own port (#340)

### 🐛 Bug Fixes

- *(cli,dashboard)* A settling release is said in the app's terms, not the guest's (#353)

### ⚙️ Miscellaneous Tasks

- Cap cognitive complexity and enforce api layering with Biome (#343)

## [2026.8.28-1]

### 🚀 Features

- *(cli,dashboard)* An owner may ask for the extra public port (#332)
- *(api)* A value may name the public port an app has, not one it has not (#330)
- An app may ask for a public port besides HTTP, and is forwarded it (#328)
- *(runtime)* A guest is told the address and extra port it is reached at (#323)
- A value may only name a runtime one the guest offers (#320)
- *(runtime)* The guest names the directory its volume is mounted at (#319)

### 🚜 Refactor

- [**breaking**] A release that is serving is running, not active (#331)
- *(runtime)* [**breaking**] The port a tenant is handed is spelled one way (#321)
- [**breaking**] An app config carries an httpPort, not a guestPort (#317)
- The port a binary listens on is called its HTTP port (#316)

## [2026.8.27-2]

### 🚀 Features

- *(runtime)* A tenant value can name a runtime one (#306)
- *(dashboard)* The files tab asks the same table every other surface does (#305)
- *(cli)* One table decides what an app's state lets a command do (#303)

### 🐛 Bug Fixes

- A suspended app is not offered a release that would never start (#301)

### 🚜 Refactor

- What an app is doing is read the same way on both surfaces (#302)

## [2026.8.27-1]

### 🚀 Features

- *(app-operations)* A failed app's files say so rather than asking a host (#285)
- *(cli)* Nib apps update changes how an app starts, not its binary (#277)
- *(app-operations)* A release can reuse the binary the app already runs (#276)
- *(cli)* The installer says which of the two things it is doing (#267)

## [2026.8.25-1]

### 🚀 Features

- *(api)* Nibrun sizes the machine, not the owner (#261)
- *(protocol)* An app starts at 256 MiB rather than 512 (#259)
- *(agent,api)* The export bundle carries the variables the app was deployed with (#258)
- *(api,dashboard)* A suspended app says so once the microVM is down (#249)

## [2026.8.21-1]

### 🚀 Features

- *(api,cli,dashboard)* An app can be suspended and resumed (#246)

## [2026.8.20-2]

### 🚀 Features

- *(dashboard)* A new app's environment can come from a .env file (#233)
- *(api,cli)* An environment patch edits the variables it names, and only those (#231)
- *(cli,dashboard)* An app is addressed by the domain its owner brought (#230)

### ⚙️ Miscellaneous Tasks

- Bun 1.4 ships what the build was pulling a canary for (#238)

## [2026.8.20-1]

### 🚀 Features

- *(api)* A deployment says what happened to it (#220)
- *(cli,dashboard)* An owner adds a domain and is handed the records to place (#199)
- *(api)* A hostname is routed once it has earned it, not once it is asked for (#197)
- *(cli)* An installer that puts nib on a machine (#213)
- *(cli)* Nib says which version of itself it is (#211)
- *(cli)* One binary per platform a release ships to (#205)
- An app runs with the environment its owner set (#196)
- *(agent)* An export reads a checkpoint, so a tenant is frozen only for the cut (#176)
- *(dashboard)* The dashboard is drawn in the sketchpad theme (#172)
- An upload says how far along it is (#171)
- A binary reaches the store without passing through the api (#150)
- *(app-operations)* The flows the cli and the dashboard both drive (#148)
- *(cli)* An owner reads what apps they have and what state each is in (#134)
- *(cli)* An owner who named no app is asked which one (#133)
- *(cli)* An owner deletes their app from their terminal (#127)
- *(cli)* An owner lists their app's filesystem from their terminal (#124)
- *(cli)* An owner downloads a copy of their app from their terminal (#123)
- An owner follows their app's output from their terminal (#122)
- A terminal is signed in by the browser that already is (#119)
- *(cli)* An owner runs a binary from their terminal (#115)
- *(api)* A host is told what to run, and its report moves the release (#109)
- *(api)* Deployments (#69)
- *(api)* Artifacts (#68)
- *(api)* Apps and their hostnames (#67)
- *(api)* Derive a frozen platform hostname from an app name (#66)
- *(api)* The api asks a host for a directory and logs the answer (#97)
- *(protocol)* A directory listing has a shape (#95)
- *(logs)* The agent writes tenant output to the store, not the api (#85)
- *(logs)* Stream tenant output from microvms (#59)
- *(protocol)* An artifact carries the name it was uploaded under (#54)
- *(runtime)* Let a tenant binary take arguments (#37)
- *(infra)* Give agents a private path to the api (#31)
- *(protocol)* Add the control plane / agent contract (#12)
- Api client

### 🐛 Bug Fixes

- *(cli)* Deleting an app says everything that goes with it (#137)
- Every line an app writes in one millisecond reaches the reader (#131)
- An exported app arrives whole and ready to run (#130)
- *(api)* An app is created with the arguments it was given (#120)
- *(api)* Deleting an app reclaims the filesystem it was using (#111)
- *(protocol)* An export names the binary it packages (#105)

### 🚜 Refactor

- *(app-operations)* Deleting an app is the same request from either surface (#158)
- *(app-operations)* An export is asked for and waited on the same way (#157)
- *(app-operations)* Deploying an app is one sequence wherever it starts (#156)
- *(api-client)* Move uwrap to api client (#147)
- *(cli)* Listing inside an app is spelled apps files ls (#138)
- *(cli)* An owner names an app the same way wherever they name one (#126)
- *(api)* A path segment is a string until a handler parses it (#117)
- A branded type is parsed into rather than asserted (#116)
- The api client carries one surface, and the agent uses it (#71)
- *(protocol)* The protocol says only what it does (#62)
- The network is the boundary, not a shared secret (#56)
- *(protocol)* Let the host say where a volume went (#40)

### 📚 Documentation

- Cut the AGENTS.md files back to what the code cannot say (#29)

### ⚡ Performance

- A deploy is ready as soon as the tenant answers (#132)

### ⚙️ Miscellaneous Tasks

- *(cli)* The first dated release accounts for everything before it (#222)
- *(cli)* The CLI is versioned by the day it ships (#217)
- *(cli)* A release train of its own, cut from cli-v tags (#206)

