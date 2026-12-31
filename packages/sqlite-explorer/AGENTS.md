# SQLite explorer

- Reuse LibreDB’s `StudioWorkspace`; keep connection forms and app navigation in the host.
- Keep tokens in memory, outside workspace props and browser storage. Queries run in the browser.
- Relay database errors. Execute editor SQL unchanged and without pagination; page only table previews.
- Import package CSS into the host’s Tailwind stylesheet after its theme.
- Bundle Monaco with Vite and configure its loader after importing LibreDB. Hosts must define `process.env.NEXT_PUBLIC_BASE_PATH` and `process.env.NEXT_PUBLIC_MONACO_VS_PATH` as empty strings.
- Keep LibreDB patches here, registered in the root package.json because Bun ignores workspace registrations. Recheck them on upgrades; composite/ambiguous constraints and blob keys have no navigation.
- Remove the root `@grpc/grpc-js` override once LibreDB's pin includes the fix for GHSA-f596-whhp-79r4 (1.14.6 or later).
- Monaco's ESM sanitizer is patched to import the audited DOMPurify package instead of its vendored copy. Keep the root override until Monaco updates its exact dependency; changing only the override does not fix the vendored code. Recheck both on upgrades.
