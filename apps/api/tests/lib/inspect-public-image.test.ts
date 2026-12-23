import { expect, test } from 'bun:test';
import { BadRequestError } from '#lib/errors.ts';
import { inspectPublicImage, type RegistryFetch } from '#lib/inspect-public-image.ts';
import { parsePublicImageReference } from '#lib/public-image-reference.ts';

const SHA256_HEX_LENGTH = 64;
const INDEX = 'b'.repeat(SHA256_HEX_LENGTH);
const PLATFORM = 'c'.repeat(SHA256_HEX_LENGTH);
const CONFIG = 'd'.repeat(SHA256_HEX_LENGTH);

test('an official image name is a Docker Hub library repository', () => {
  expect(parsePublicImageReference('nginx').repository).toBe('docker.io/library/nginx');
  expect(parsePublicImageReference('nginx:alpine').tag).toBe('alpine');
  expect(parsePublicImageReference('ghcr.io/org/app:1.2').repository).toBe('ghcr.io/org/app');
});

test('a private registry is refused before it is fetched', () => {
  expect(() => parsePublicImageReference('example.com/app:latest')).toThrow(BadRequestError);
});

test('a tag is pinned to the index digest and startup comes from the Linux amd64 config', async () => {
  const inspected = await inspectPublicImage({
    reference: 'nginx:alpine',
    fetch: registry(),
  });
  expect(inspected).toEqual({
    reference: `docker.io/library/nginx@sha256:${INDEX}`,
    program: '/usr/sbin/nginx',
    args: ['-g', 'daemon off;'],
    workingDirectory: '/usr/share/nginx/html',
    httpPort: 80,
  });
});

function registry(): RegistryFetch {
  return ({ url, init }) => {
    const authorization = new Headers(init?.headers).get('authorization');
    if (url.pathname === '/token') {
      return Promise.resolve(json({ body: { token: 'public' } }));
    }
    if (authorization !== 'Bearer public') {
      return Promise.resolve(
        new Response(null, {
          status: 401,
          headers: {
            'www-authenticate':
              'Bearer realm="https://auth.docker.io/token",service="registry.docker.io",scope="repository:library/nginx:pull"',
          },
        }),
      );
    }
    if (url.pathname.endsWith('/manifests/alpine')) {
      return Promise.resolve(
        json({
          body: index(),
          headers: {
            'content-type': 'application/vnd.oci.image.index.v1+json',
            'docker-content-digest': `sha256:${INDEX}`,
          },
        }),
      );
    }
    if (url.pathname.endsWith(`/manifests/sha256:${PLATFORM}`)) {
      return Promise.resolve(json({ body: manifest() }));
    }
    if (url.pathname.endsWith(`/blobs/sha256:${CONFIG}`)) {
      return Promise.resolve(json({ body: config() }));
    }
    return Promise.resolve(new Response(null, { status: 404 }));
  };
}

function index() {
  return {
    mediaType: 'application/vnd.oci.image.index.v1+json',
    manifests: [
      {
        digest: `sha256:${PLATFORM}`,
        platform: { os: 'linux', architecture: 'arm64' },
      },
      {
        digest: `sha256:${PLATFORM}`,
        platform: { os: 'linux', architecture: 'amd64' },
      },
    ],
  };
}

function manifest() {
  return {
    mediaType: 'application/vnd.oci.image.manifest.v1+json',
    config: { digest: `sha256:${CONFIG}` },
  };
}

function config() {
  return {
    config: {
      Entrypoint: ['/usr/sbin/nginx'],
      Cmd: ['-g', 'daemon off;'],
      WorkingDir: '/usr/share/nginx/html',
      ExposedPorts: { '80/tcp': {}, '443/udp': {} },
    },
  };
}

function json({ body, headers }: { body: unknown; headers?: Record<string, string> }): Response {
  return new Response(JSON.stringify(body), { status: 200, headers });
}
