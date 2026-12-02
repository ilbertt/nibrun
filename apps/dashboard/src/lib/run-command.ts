import { NIBRUNNER_APP_DIRECTORY, NIBRUNNER_EXECUTABLE_PATH } from '@repo/global-constants';

// What a POSIX shell reads as one word as it stands. Anything else is wrapped in single quotes,
// inside which every character is literal — so an argument holding a space, a quote or a `$` is
// copied out as the one argument it is rather than as whatever a shell would make of it.
const BARE_WORD = /^[\w@%+=:,./-]+$/;

export function shellWord(word: string): string {
  return BARE_WORD.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`;
}

export function runCommand({
  program,
  args,
}: {
  program: string;
  args: readonly string[];
}): string {
  return [program, ...args].map(shellWord).join(' ');
}

export function deployedRun({
  artifact,
  args,
}: {
  artifact: { originalFileName: string } | { program: string; workingDirectory: string };
  args: readonly string[];
}) {
  const { program, workingDirectory } =
    'program' in artifact
      ? artifact
      : { program: NIBRUNNER_EXECUTABLE_PATH, workingDirectory: NIBRUNNER_APP_DIRECTORY };
  return { command: runCommand({ program, args }), workingDirectory };
}
