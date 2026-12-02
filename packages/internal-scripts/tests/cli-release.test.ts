import { expect, test } from 'bun:test';
import { nextCliVersion } from '#shared/cli-release.ts';

test('the first build of a UTC month ignores other months and historical prereleases', () => {
  const date = new Date('2027-01-01T00:30:00+01:00');
  const tags = ['cli-v2026.11.8', 'cli-v2027.1.0', 'cli-v2026.12.31-1', 'v2026.12.9'];
  expect(nextCliVersion({ date, tags })).toBe('2026.12.0');
});

test('a later build follows the highest stable CLI tag even when tags are missing', () => {
  const date = new Date('2027-01-01T00:00:00Z');
  const tags = ['cli-v2027.1.10', 'cli-v2027.1.2', 'cli-v2027.1.30-1', 'cli-v2027.1.099'];
  expect(nextCliVersion({ date, tags })).toBe('2027.1.11');
});
