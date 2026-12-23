import { expect, test } from 'bun:test';
import { DEPLOY_PRESETS } from '#presets.ts';
import { findUpdate } from '#scripts/updates/releases.ts';

test('SquareSphere advances from the Forgejo release and hashes the matching binary', async () => {
  const preset = DEPLOY_PRESETS.squaresphere;
  const origin = new URL(preset.deployLink.binary).origin;
  const repository = '/lourenco/squaresphere';
  const releases = `${origin}/api/v1/repos${repository}/releases`;
  const version = 'v9.1';
  const name = 'squaresphere-linux-amd64';
  const binary = `${origin}${repository}/releases/download/${version}/${name}`;
  const releaseUrl = `${origin}${repository}/releases/tag/${version}`;
  function request(url: string): Promise<Response> {
    switch (url) {
      case `${releases}/latest`:
        return Promise.resolve(
          Response.json({
            tag_name: version,
            draft: false,
            prerelease: false,
            published_at: '2026-12-20T00:00:00Z',
            html_url: releaseUrl,
            assets: [{ name, browser_download_url: binary }],
          }),
        );
      case `${releases}/tags/${preset.version}`:
        return Promise.resolve(Response.json({ published_at: '2026-12-14T00:00:00Z' }));
      case binary:
        return Promise.resolve(new Response('abc'));
      default:
        throw new Error(`Unexpected release request: ${url}`);
    }
  }

  const update = await findUpdate({ slug: 'squaresphere', preset, request });

  expect(update).toMatchObject({
    releaseUrl,
    next: {
      version,
      binary,
      sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    },
  });
});
