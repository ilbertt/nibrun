import { expect, test } from 'bun:test';
import { DEPLOY_PRESETS, type DeployPreset } from '#presets.ts';
import { findUpdate, type PresetUpdate, type Release } from '#scripts/updates/releases.ts';
import { updatePresetSource } from '#scripts/updates/source.ts';

const SHA256_HEX_LENGTH = 64;
const POCKETBASE_DOWNLOADS = 'https://pocketbase.io/docs/';
const POCKETBASE_RELEASE = 'https://ganigeorgiev.com/meta/pocketbase/pocketbase/download/v99.0.0/';
const POCKETBASE_LINUX_AMD64 = 'pocketbase_99.0.0_linux_amd64.zip';
const POCKETBASE_LINUX_ARM64 = 'pocketbase_99.0.0_linux_arm64.zip';
const COMMIT_SHA = 'aef66c462abe817e33aad91d97aa782a1e2ad2c7';
const COMMIT_ARCHIVES = [
  `https://github.com/example/studio/archive/${COMMIT_SHA}.tar.gz`,
  `https://github.com/example/studio/archive/${COMMIT_SHA}.zip`,
  `https://codeload.github.com/example/studio/tar.gz/${COMMIT_SHA}`,
  `https://codeload.github.com/example/studio/zip/${COMMIT_SHA}`,
  `https://codeload.github.com/example/studio/legacy.tar.gz/${COMMIT_SHA}`,
  `https://api.github.com/repos/example/studio/tarball/${COMMIT_SHA}`,
  `https://api.github.com/repos/example/studio/zipball/${COMMIT_SHA}`,
];
const ARCHIVE_PRESET = {
  ...DEPLOY_PRESETS.pocketbase,
  projectUrl: 'https://github.com/example/studio',
  version: '1.0.0',
  deployLink: {
    binary: 'https://github.com/example/runtime/releases/download/v2.0.0/runtime.zip',
    sha256: 'b'.repeat(SHA256_HEX_LENGTH),
    'initial-data':
      'https://github.com/example/studio/releases/download/1.0.0/studio-1.0.0-linux-x64.tar.gz',
  },
} satisfies DeployPreset;

function releaseRequest(options: { preset: DeployPreset; version: string; assetName: string }) {
  const { preset, version, assetName } = options;
  const download = new URL(preset.deployLink['initial-data'] ?? preset.deployLink.binary!);
  const [, owner, name] = download.pathname.split('/');
  const repository = `${owner}/${name}`;
  const endpoint = `https://api.github.com/repos/${repository}/releases`;
  const binary = `https://github.com/${repository}/releases/download/${version}/${assetName}`;
  const checksum = 'a'.repeat(SHA256_HEX_LENGTH);
  const latest: Release = {
    tag_name: version,
    draft: false,
    prerelease: false,
    published_at: '2026-10-15T00:00:00Z',
    html_url: `https://github.com/${repository}/releases/tag/${version}`,
    assets: [{ name: assetName, browser_download_url: binary, digest: `sha256:${checksum}` }],
  };
  const current = { ...latest, tag_name: preset.version, published_at: '2026-10-14T00:00:00Z' };
  function request(url: string): Promise<Response> {
    if (url === `${endpoint}?per_page=100`) {
      return Promise.resolve(Response.json([latest, current]));
    }
    if (url === `${endpoint}/tags/${preset.version}`) {
      return Promise.resolve(Response.json(current));
    }
    throw new Error(`Unexpected release request: ${url}`);
  }
  return { request, binary, checksum, endpoint, latest, current };
}

function unexpectedReleaseRequest(url: string): Promise<Response> {
  throw new Error(`Unexpected release request for a fixed commit: ${url}`);
}

async function writtenUpdate(options: { preset: DeployPreset; update: PresetUpdate }) {
  const { preset, update } = options;
  const presets = {
    [update.slug]: { version: preset.version, deployLink: preset.deployLink },
    unchanged: { version: preset.version, deployLink: preset.deployLink },
  };
  const written = await updatePresetSource({
    source: `export const DEPLOY_PRESETS = ${JSON.stringify(presets)};`,
    updates: [update],
  });
  const { version, ...pins } = update.next;
  const expected = {
    ...presets,
    [update.slug]: { version, deployLink: { ...preset.deployLink, ...pins } },
  };
  expect(written).toBe(`export const DEPLOY_PRESETS = ${JSON.stringify(expected)};`);
}

test('an application archive updates without changing its pinned runtime', async () => {
  const preset = ARCHIVE_PRESET;
  const release = releaseRequest({
    preset,
    version: '99.0.0',
    assetName: 'studio-99.0.0-linux-x64.tar.gz',
  });
  const update = await findUpdate({ slug: 'studio', preset, request: release.request });

  expect(update).toBeDefined();
  expect(update!.next).toEqual({
    version: '99.0.0',
    binary: preset.deployLink.binary,
    sha256: preset.deployLink.sha256,
    'initial-data': release.binary,
  });
  await writtenUpdate({ preset, update: update! });
});

test('a shared executable and dashboard archive updates both URLs and the checksum', async () => {
  const preset = DEPLOY_PRESETS.zeroclaw;
  const release = releaseRequest({
    preset,
    version: 'v99.0.0',
    assetName: 'zeroclaw-x86_64-unknown-linux-musl.tar.gz',
  });
  const update = await findUpdate({ slug: 'zeroclaw', preset, request: release.request });

  expect(update!.next).toEqual({
    version: 'v99.0.0',
    binary: release.binary,
    'initial-data': release.binary,
    sha256: release.checksum,
  });
  await writtenUpdate({ preset, update: update! });
});

test('binary-only presets still update their executable and checksum', async () => {
  const preset = DEPLOY_PRESETS.openbao;
  const release = releaseRequest({
    preset,
    version: 'v99.0.0',
    assetName: 'openbao_99.0.0_linux_amd64.tar.gz',
  });
  const update = await findUpdate({ slug: 'openbao', preset, request: release.request });

  expect(update).toBeDefined();
  expect(update!.next).toEqual({
    version: 'v99.0.0',
    binary: release.binary,
    sha256: release.checksum,
    'initial-data': undefined,
  });
  await writtenUpdate({ preset, update: update! });
});

function pocketBaseReleaseRequest(checksums: string) {
  function request(url: string): Promise<Response> {
    if (url === POCKETBASE_DOWNLOADS) {
      return Promise.resolve(
        new Response(
          `<a href="${POCKETBASE_RELEASE}${POCKETBASE_LINUX_ARM64}">ARM64</a>
           <a href="${POCKETBASE_RELEASE}${POCKETBASE_LINUX_AMD64}">x64</a>`,
        ),
      );
    }
    if (url === `${POCKETBASE_RELEASE}checksums.txt`) {
      return Promise.resolve(new Response(checksums));
    }
    throw new Error(`Unexpected PocketBase release request: ${url}`);
  }
  return request;
}

test('PocketBase updates to the Linux amd64 release with its published checksum', async () => {
  const preset = DEPLOY_PRESETS.pocketbase;
  const sha256 = 'a'.repeat(SHA256_HEX_LENGTH);
  const request = pocketBaseReleaseRequest(
    `${'b'.repeat(SHA256_HEX_LENGTH)}  ${POCKETBASE_LINUX_ARM64}\n${sha256}  ${POCKETBASE_LINUX_AMD64}\n`,
  );
  const update = await findUpdate({ slug: 'pocketbase', preset, request });

  if (!update) {
    throw new Error('Expected a new PocketBase release');
  }
  expect(update.next).toEqual({
    version: 'v99.0.0',
    binary: `${POCKETBASE_RELEASE}${POCKETBASE_LINUX_AMD64}`,
    sha256,
    'initial-data': undefined,
  });
  await writtenUpdate({ preset, update });
});

test('PocketBase refuses a release without a checksum for the selected archive', async () => {
  const request = pocketBaseReleaseRequest(
    `${'b'.repeat(SHA256_HEX_LENGTH)}  ${POCKETBASE_LINUX_ARM64}\n`,
  );

  await expect(
    findUpdate({ slug: 'pocketbase', preset: DEPLOY_PRESETS.pocketbase, request }),
  ).rejects.toThrow(`No SHA-256 checksum for ${POCKETBASE_LINUX_AMD64}`);
});

test('BugStage advances to the newer default-channel archive and hashes its bytes', async () => {
  const preset = DEPLOY_PRESETS.bugstage;
  const origin = 'https://ganigeorgiev.com';
  const version = 'v9.1.2';
  const name = 'bugstage_9.1.2_linux_amd64.zip';
  const binary = `${origin}/meta/bugstage/bugstage/download/${version}/${name}`;
  function request(url: string): Promise<Response> {
    const endpoint = new URL(url);
    if (
      endpoint.origin === origin &&
      endpoint.pathname === '/api/collections/releases/records' &&
      endpoint.searchParams.get('filter')?.includes('channel.name="default"')
    ) {
      return Promise.resolve(Response.json({ items: [{ tag: version, files: [name] }] }));
    }
    if (url === binary) {
      return Promise.resolve(new Response('abc'));
    }
    throw new Error(`Unexpected release request: ${url}`);
  }

  const update = await findUpdate({ slug: 'bugstage', preset, request });

  expect(update?.next).toMatchObject({
    version,
    binary,
    sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  });
});

test('PocketOne uses the newer published prerelease and ignores drafts', async () => {
  const configured = DEPLOY_PRESETS.pocketone;
  const version = 'v0.0.1-alpha.8';
  const preset = {
    ...configured,
    version,
    deployLink: {
      ...configured.deployLink,
      binary: configured.deployLink.binary.replaceAll(
        configured.version.slice(1),
        version.slice(1),
      ),
    },
  };
  const release = releaseRequest({
    preset,
    version: 'v0.0.1-alpha.10',
    assetName: 'pocketone_0.0.1-alpha.10_linux_amd64.zip',
  });
  const current = { ...release.current, prerelease: true };
  const latest = { ...release.latest, prerelease: true };
  function request(url: string): Promise<Response> {
    if (url === `${release.endpoint}?per_page=100`) {
      return Promise.resolve(
        Response.json([
          {
            ...latest,
            tag_name: 'v0.0.1-alpha.11',
            published_at: '2026-10-16T00:00:00Z',
            draft: true,
          },
          current,
          latest,
        ]),
      );
    }
    throw new Error(`Unexpected PocketOne release request: ${url}`);
  }

  const update = await findUpdate({ slug: 'pocketone', preset, request });

  expect(update?.next).toMatchObject({
    version: 'v0.0.1-alpha.10',
    binary: release.binary,
    sha256: release.checksum,
  });
});

test.each([false, true])(
  'a stable Memos pin ignores a newer RC (stable update: %s)',
  async (hasStable) => {
    const preset = DEPLOY_PRESETS.memos;
    const stable = releaseRequest({
      preset,
      version: '99.0.0',
      assetName: 'memos_99.0.0_linux_amd64.tar.gz',
    });
    const rc = releaseRequest({
      preset,
      version: '99.1.0-rc.2',
      assetName: 'memos_99.1.0-rc.2_linux_amd64.tar.gz',
    });
    function request(url: string): Promise<Response> {
      if (url !== `${stable.endpoint}?per_page=100`) {
        throw new Error(`Unexpected Memos release request: ${url}`);
      }
      return Promise.resolve(
        Response.json([
          { ...rc.latest, prerelease: true, published_at: '2026-10-16T00:00:00Z' },
          stable.current,
          ...(hasStable ? [stable.latest] : []),
        ]),
      );
    }

    const update = await findUpdate({ slug: 'memos', preset, request });

    expect(update?.next.version).toBe(hasStable ? '99.0.0' : undefined);
  },
);

test('a pinned release is not replaced when all listed releases are older', async () => {
  const preset = DEPLOY_PRESETS.pocketone;
  const release = releaseRequest({ preset, version: 'v99.0.0-rc.1', assetName: 'unused.zip' });
  function request(url: string): Promise<Response> {
    if (url === `${release.endpoint}?per_page=100`) {
      return Promise.resolve(Response.json([{ ...release.latest, prerelease: true }]));
    }
    if (url === `${release.endpoint}/tags/${preset.version}`) {
      return Promise.resolve(
        Response.json({
          ...release.current,
          prerelease: true,
          published_at: '2026-10-16T00:00:00Z',
        }),
      );
    }
    throw new Error(`Unexpected PocketOne release request: ${url}`);
  }

  expect(await findUpdate({ slug: 'pocketone', preset, request })).toBeUndefined();
});

test('a newly published backport does not replace a higher pinned version', async () => {
  const configured = DEPLOY_PRESETS.opencloud;
  const version = 'v9.3.0';
  const preset = {
    ...configured,
    version,
    deployLink: {
      ...configured.deployLink,
      binary: configured.deployLink.binary.replaceAll(configured.version, version),
    },
  };
  const release = releaseRequest({
    preset,
    version: 'v9.1.2',
    assetName: 'opencloud-9.1.2-linux-amd64',
  });
  expect(await findUpdate({ slug: 'opencloud', preset, request: release.request })).toBeUndefined();
});

test('an unchanged application archive does not follow the runtime release', async () => {
  const preset = ARCHIVE_PRESET;
  const release = releaseRequest({
    preset,
    version: preset.version,
    assetName: 'unused.tar.gz',
  });
  expect(await findUpdate({ slug: 'studio', preset, request: release.request })).toBeUndefined();
});

test('a missing application archive refuses an update', async () => {
  const preset = ARCHIVE_PRESET;
  const release = releaseRequest({ preset, version: '99.0.0', assetName: 'source.zip' });
  await expect(findUpdate({ slug: 'studio', preset, request: release.request })).rejects.toThrow(
    'has no asset named studio-99.0.0-linux-x64.tar.gz',
  );
});

test.each(COMMIT_ARCHIVES)('a source application commit stays fixed: %s', async (archive) => {
  const preset = {
    ...ARCHIVE_PRESET,
    version: COMMIT_SHA,
    deployLink: { ...ARCHIVE_PRESET.deployLink, 'initial-data': archive },
  };
  expect(
    await findUpdate({ slug: 'studio', preset, request: unexpectedReleaseRequest }),
  ).toBeUndefined();
});

test.each(COMMIT_ARCHIVES)(
  'a binary release updates without rewriting source seed data: %s',
  async (archive) => {
    const binaryPreset = DEPLOY_PRESETS.openbao;
    const preset = {
      ...binaryPreset,
      deployLink: { ...binaryPreset.deployLink, 'initial-data': archive },
    };
    const release = releaseRequest({
      preset: binaryPreset,
      version: 'v99.0.0',
      assetName: 'openbao_99.0.0_linux_amd64.tar.gz',
    });
    const update = await findUpdate({ slug: 'openbao', preset, request: release.request });

    expect(update!.next).toEqual({
      version: 'v99.0.0',
      binary: release.binary,
      sha256: release.checksum,
      'initial-data': archive,
    });
    await writtenUpdate({ preset, update: update! });
  },
);

test('an unpinned runtime with commit initial data stays unpinned', async () => {
  const preset: DeployPreset = {
    ...ARCHIVE_PRESET,
    version: COMMIT_SHA,
    deployLink: {
      binary: 'https://github.com/example/runtime/releases/latest/download/runtime.zip',
      'initial-data': COMMIT_ARCHIVES[0],
    },
  };
  expect(
    await findUpdate({ slug: 'studio', preset, request: unexpectedReleaseRequest }),
  ).toBeUndefined();
});

test('the binary release updater leaves OCI pins alone', async () => {
  const preset: DeployPreset = {
    ...DEPLOY_PRESETS.pocketbase,
    deployLink: {
      image: `docker.io/library/busybox@sha256:${'b'.repeat(SHA256_HEX_LENGTH)}`,
      program: '/bin/busybox',
    },
  };
  expect(
    await findUpdate({ slug: 'image', preset, request: unexpectedReleaseRequest }),
  ).toBeUndefined();
});

test('a seed release from another project is preserved during a binary update', async () => {
  const binaryPreset = DEPLOY_PRESETS.openbao;
  const initialData = ARCHIVE_PRESET.deployLink['initial-data'];
  const preset = {
    ...binaryPreset,
    deployLink: { ...binaryPreset.deployLink, 'initial-data': initialData },
  };
  const release = releaseRequest({
    preset: binaryPreset,
    version: 'v99.0.0',
    assetName: 'openbao_99.0.0_linux_amd64.tar.gz',
  });
  const update = await findUpdate({ slug: 'openbao', preset, request: release.request });

  expect(update!.next.binary).toBe(release.binary);
  expect(update!.next['initial-data']).toBe(initialData);
  await writtenUpdate({ preset, update: update! });
});
