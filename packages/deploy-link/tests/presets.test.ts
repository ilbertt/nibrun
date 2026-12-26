import { expect, test } from 'bun:test';
import { namesExtraPublicPortValues } from '@repo/protocol/runtime-values';
import { defaultParseSearch, defaultStringifySearch } from '@tanstack/react-router';
import { deployLink, deploySuggestion } from '#link.ts';
import { DEPLOY_PRESETS, DeployCategory, type DeployPreset, type DeploySlug } from '#presets.ts';

const SLUGS = Object.keys(DEPLOY_PRESETS) as DeploySlug[];

test('every preset is named and says what it is', () => {
  for (const slug of SLUGS) {
    expect(DEPLOY_PRESETS[slug].title).not.toBe('');
    expect(DEPLOY_PRESETS[slug].subtitle).not.toBe('');
  }
});

// Why the link is a field rather than the rest of the preset: whatever is handed to the deploy
// screen is stringified whole into its URL, and a preset carries prose a link does not.
test('a deploy url carries the link and nothing written beside it', () => {
  for (const preset of Object.values<DeployPreset>(DEPLOY_PRESETS)) {
    const written = defaultStringifySearch(preset.deployLink);

    expect(written).not.toContain('subtitle');
    expect(written).not.toContain('category');
    expect(written).toContain(preset.deployLink.image === undefined ? 'binary=' : 'image=');
  }
});

test('a preset can suggest initial data through a rewritten deployment link', () => {
  const archiveUrl = 'https://releases.test/seed.tar.gz?signature=a%2Fb&expires=123';
  const preset: DeployPreset = {
    ...DEPLOY_PRESETS.pocketbase,
    deployLink: { ...DEPLOY_PRESETS.pocketbase.deployLink, 'initial-data': archiveUrl },
  };
  const written = defaultStringifySearch(preset.deployLink);
  const parsed = deployLink(defaultParseSearch(written));
  const configured = defaultStringifySearch({ ...parsed, minimal: undefined });

  expect(deploySuggestion(parsed).initialData).toBe(archiveUrl);
  expect(deploySuggestion(deployLink(defaultParseSearch(configured))).initialData).toBe(archiveUrl);
});

test('the Uptime Kuma preset prefills the pinned image and startup settings', () => {
  const { deployLink: preset } = DEPLOY_PRESETS['uptime-kuma'];
  const parsed = deployLink(defaultParseSearch(defaultStringifySearch(preset)));
  expect(parsed.minimal).toBe(true);
  expect(deploySuggestion(parsed)).toMatchObject({
    name: 'uptime-kuma',
    image: {
      reference: expect.stringMatching(/^docker\.io\/louislam\/uptime-kuma@sha256:[a-f0-9]{64}$/),
      program: '/usr/local/bin/node',
      workingDirectory: '/app',
    },
    args: ['server/server.js'],
    port: 3001,
    binary: undefined,
  });
});

test('the Owlee deploy link asks the owner for an app key without carrying a secret', () => {
  const search = defaultStringifySearch(DEPLOY_PRESETS.owlee.deployLink);
  const suggested = deploySuggestion(deployLink(defaultParseSearch(search)));

  expect(suggested.environment).toContainEqual({ name: 'OWLEE_APP_KEY', value: '' });
});

test('the Plaintext deploy link requires an owner-supplied admin setup code', () => {
  const search = defaultStringifySearch(DEPLOY_PRESETS.plaintext.deployLink);
  const suggested = deploySuggestion(deployLink(defaultParseSearch(search)));

  expect(suggested.environment).toContainEqual({ name: 'PLAINTEXT_SETUP_CODE', value: '' });
});

test('the PurJam deploy link keeps SQLite on the volume and uses the app’s HTTPS origin', () => {
  const search = defaultStringifySearch(DEPLOY_PRESETS.purjam.deployLink);
  const suggested = deploySuggestion(deployLink(defaultParseSearch(search)));

  // biome-ignore lint/suspicious/noTemplateCurlyInString: the syntax being validated, not an interpolation
  expect(suggested.environment).toContainEqual({ name: 'DATA', value: '${NIBRUN_DATA_DIR}' });
  expect(suggested.environment).toContainEqual({
    name: 'PUBLIC_URL',
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the syntax being validated, not an interpolation
    value: 'https://${NIBRUN_HOSTNAME}',
  });
});

test('the Excalidraw preset keeps its nginx setup as one shell argument', () => {
  const parsed = deployLink(
    defaultParseSearch(defaultStringifySearch(DEPLOY_PRESETS.excalidraw.deployLink)),
  );
  const suggested = deploySuggestion(parsed);
  expect(parsed.minimal).toBe(true);
  expect(suggested).toMatchObject({
    name: 'excalidraw',
    image: {
      reference: expect.stringMatching(/^docker\.io\/excalidraw\/excalidraw@sha256:[a-f0-9]{64}$/),
      program: '/bin/busybox',
      workingDirectory: '/',
    },
    port: 8080,
  });
  expect(suggested.args).toEqual([
    'sh',
    '-ec',
    expect.stringContaining('try_files $uri $uri/ /index.html;'),
  ]);
  expect(suggested.args?.[2]).not.toMatch(/[\r\n]/);
});

// A member nothing is in is one a catalog would render as a filter that returns an empty page.
test('every category has something in it', () => {
  for (const category of Object.values(DeployCategory)) {
    expect(SLUGS.some((slug) => DEPLOY_PRESETS[slug].category === category)).toBe(true);
  }
});

test('presets do not request extra ports or reference their runtime values', () => {
  for (const preset of Object.values<DeployPreset>(DEPLOY_PRESETS)) {
    expect(preset.deployLink).not.toHaveProperty('extra-public-port');
    for (const variable of preset.deployLink.env ?? []) {
      expect(namesExtraPublicPortValues(variable)).toBe(false);
    }
  }
});
