import * as core from '@actions/core';
import { CLI_INSTALL_COMMAND } from '@repo/global-constants';
import { CLI_TAG_PREFIX, cliVersion, readCliCliff } from '#shared/cli-release.ts';
import { optionalEnv } from '#shared/env.ts';

assertTagMatchesVersion();

const changes = await readCliCliff({ latest: true, strip: 'header' });

const notes = `${changes.trimEnd()}\n${installSection()}${attestationFooter()}`;

// Written where the workflow points rather than printed, because `bun run --filter` labels every
// line of stdout with the package it came from. Without the variable this is a local preview.
const outFile = optionalEnv('RELEASE_NOTES_FILE');
if (outFile) {
  await Bun.write(outFile, notes);
} else {
  console.log(notes);
}

/**
 * A tag is pushed by hand, so it can name a version the package was never bumped to. Nothing
 * downstream would notice — the assets would ship under a number that matches no source — and this
 * is the last step before the release exists, so it is where the two are made to agree.
 */
function assertTagMatchesVersion() {
  const tag = optionalEnv('GITHUB_REF_NAME');
  if (!tag) {
    return;
  }

  const expected = `${CLI_TAG_PREFIX}${cliVersion}`;
  if (tag !== expected) {
    core.setFailed(
      `Tag ${tag} does not match the CLI version on this commit (expected ${expected}).`,
    );
    process.exit(1);
  }
}

// A macOS browser download would be quarantined because the binary has no signature Gatekeeper accepts.
function installSection() {
  return `
## Install or update

On macOS and Linux:

\`\`\`sh
${CLI_INSTALL_COMMAND}
\`\`\`

On Windows, download the \`nib-windows-*.exe\` for your architecture (x64 or ARM64).
To verify it, compare \`Get-FileHash <downloaded-file> -Algorithm SHA256\` in PowerShell
with the matching line in \`checksums.txt\`. Save it as \`nib.exe\` in a folder on your
PATH and run \`nib --version\`. No Bun installation is needed.

\`nib upgrade\` is not available on Windows. To update, close any running \`nib\` commands
and replace \`nib.exe\` with the new download. For local app binaries passed to \`nib run\`,
use forward slashes in paths (for example, \`C:/build/my-server\`). The app binary itself
must still target Linux x86_64.
`;
}

function attestationFooter() {
  const attestationUrl = optionalEnv('ATTESTATION_URL');
  if (!attestationUrl) {
    return '';
  }

  return `
---

🔒 Every asset here was built and signed on GitHub Actions. Verify the build provenance [here](${attestationUrl}).
`;
}
