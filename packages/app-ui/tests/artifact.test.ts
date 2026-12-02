import { expect, test } from 'bun:test';
import { artifactName } from '#artifact.ts';

test('an image repository labels the release', () => {
  const image = { repository: 'ghcr.io/owner/app' };
  expect(artifactName(image)).toBe('ghcr.io/owner/app');
});

test('uploaded binaries keep their original executable name', () => {
  const binary = { originalFileName: 'my-server' };
  expect(artifactName(binary)).toBe('my-server');
});
