import { describe, expect, test } from 'bun:test';
import { deployedRun, runCommand } from '#lib/run-command.ts';

describe('the command uses the selected program path', () => {
  test('a binary with no arguments runs bare', () => {
    expect(runCommand({ program: './server', args: [] })).toBe('./server');
  });

  test('arguments follow it in the order they are configured', () => {
    expect(runCommand({ program: './server', args: ['serve', '--verbose'] })).toBe(
      './server serve --verbose',
    );
  });
});

/**
 * The whole point of the button is that what lands on the clipboard can be pasted, and an
 * argument is arbitrary text: a value carrying a space is one argument, not two, and one carrying
 * a `$` is text rather than something a shell should go and look up.
 */
describe('an argument reaches the clipboard as the one argument it is', () => {
  test('a space is quoted rather than left to split the argument', () => {
    expect(runCommand({ program: './server', args: ['--name', 'my app'] })).toBe(
      "./server --name 'my app'",
    );
  });

  test('a shell expansion is quoted rather than left to expand', () => {
    expect(runCommand({ program: './server', args: ['--greet=$USER; rm -rf /'] })).toBe(
      "./server '--greet=$USER; rm -rf /'",
    );
  });

  test('a single quote closes the quoting, escapes, and opens it again', () => {
    expect(runCommand({ program: './server', args: ["it's"] })).toBe("./server 'it'\\''s'");
  });

  test('a name with a space is quoted along with the path that runs it', () => {
    expect(runCommand({ program: './my server', args: [] })).toBe("'./my server'");
  });
});

test('an uploaded binary shows the actual guest command and its working directory', () => {
  expect(
    deployedRun({ artifact: { originalFileName: 'uploaded-server' }, args: ['serve'] }),
  ).toEqual({
    command: '/mnt/artifact/server serve',
    workingDirectory: '/app',
  });
});

test('an image retains its absolute program path and its configured working directory', () => {
  expect(
    deployedRun({
      artifact: { program: '/usr/local/bin/node', workingDirectory: '/srv/kuma' },
      args: ['server/server.js'],
    }),
  ).toEqual({
    command: '/usr/local/bin/node server/server.js',
    workingDirectory: '/srv/kuma',
  });
});
