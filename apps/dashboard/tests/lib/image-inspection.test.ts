import { expect, test } from 'bun:test';
import { emptyImageSource } from '#lib/app-source.ts';
import { applyImageInspection, type InspectedImage } from '#lib/image-inspection.ts';

const SHA256_HEX_LENGTH = 64;
const FIRST_DIGEST = 'a'.repeat(SHA256_HEX_LENGTH);
const NEXT_DIGEST = 'b'.repeat(SHA256_HEX_LENGTH);

const INSPECTION: InspectedImage = {
  reference: `docker.io/library/nginx@sha256:${FIRST_DIGEST}`,
  program: '/usr/sbin/nginx',
  args: ['-g', 'daemon off;'],
  workingDirectory: '/usr/share/nginx/html',
  httpPort: 80,
};

test('a first read fills the paths the image names and leaves a path the user typed', () => {
  const filled = applyImageInspection({
    current: {
      source: { ...emptyImageSource(), reference: 'nginx:alpine', program: '/bin/custom' },
      args: undefined,
      port: undefined,
    },
    inspection: INSPECTION,
    previous: undefined,
  });
  expect(filled.source.reference).toBe(INSPECTION.reference);
  expect(filled.source.program).toBe('/bin/custom');
  expect(filled.source.workingDirectory).toBe('/usr/share/nginx/html');
  expect(filled.args).toBe('-g\ndaemon off;');
  expect(filled.port).toBe('80');
});

test('a later read does not replace a path the user changed after the first fill', () => {
  const next = applyImageInspection({
    current: {
      source: {
        ...emptyImageSource(),
        reference: 'nginx:1.27',
        program: '/usr/sbin/nginx',
        workingDirectory: '/data',
      },
      args: '-g\ndaemon off;',
      port: '8080',
    },
    inspection: {
      ...INSPECTION,
      reference: `docker.io/library/nginx@sha256:${NEXT_DIGEST}`,
    },
    previous: INSPECTION,
  });
  expect(next.source.program).toBe('/usr/sbin/nginx');
  expect(next.source.workingDirectory).toBe('/data');
  expect(next.port).toBe('8080');
  expect(next.source.reference.endsWith(NEXT_DIGEST)).toBe(true);
});
