import { expect, test } from 'bun:test';
import { defaultParseSearch, defaultStringifySearch } from '@tanstack/react-router';
import { type DeployLink, type DeploySuggestion, deployLink, deploySuggestion } from '#link.ts';

const HOSTNAME = `\${NIBRUN_HOSTNAME}`;
const CHECKSUM = 'd9403d88cdf0684fbb9d8e97cf3508e9fb4506cf309a34e42653a1c2bc04a298';

const EVERYTHING = `?name=my-app&port=9000&arg=serve&arg=--verbose&env=API_KEY&env=GREETING=hello&env=URL=https://${HOSTNAME}`;

const BINARY_URL = 'https://releases.test/v1/my-server';

const ASKED: DeploySuggestion = {
  name: 'my-app',
  port: 9000,
  args: ['serve', '--verbose'],
  environment: [
    { name: 'API_KEY', value: '' },
    { name: 'GREETING', value: 'hello' },
    { name: 'URL', value: `https://${HOSTNAME}` },
  ],
};

function written(link: string): DeployLink {
  return deployLink(defaultParseSearch(link));
}

function followed(link: string): DeploySuggestion {
  return deploySuggestion(written(link));
}

/**
 * The link as the router writes it back, which is what the address bar holds the moment the page
 * navigates — following the ghost button out of the minimal form, or coming back through signing
 * in. Whatever a link asked for has to survive being written by the router that read it.
 */
function rewritten(link: string): string {
  return defaultStringifySearch(written(link));
}

/**
 * The binary is not part of what a deploy configures — it is what is deployed — so a link carrying
 * one is the difference between a form to fill in and a button to press.
 */
test('a link may carry the binary itself', () => {
  expect(followed(`?binary=${BINARY_URL}`).binary).toBe(BINARY_URL);
  expect(followed(rewritten(`?binary=${BINARY_URL}`)).binary).toBe(BINARY_URL);
});

/**
 * Carried as it was written rather than checked here: what this end drops, nothing downstream can
 * miss — and a deploy that went ahead without the checksum the link came with is the one outcome
 * carrying one has to rule out. The form is where a malformed one is refused by name.
 */
test('a link may carry what the url should hash to', () => {
  expect(followed(`?binary=${BINARY_URL}&sha256=${CHECKSUM}`).sha256).toBe(CHECKSUM);
  expect(followed(rewritten(`?binary=${BINARY_URL}&sha256=${CHECKSUM}`)).sha256).toBe(CHECKSUM);
  expect(followed(`?sha256=${CHECKSUM.toUpperCase()}`).sha256).toBe(CHECKSUM);
  expect(followed('?sha256=').sha256).toBeUndefined();
  expect(followed('?sha256=not-a-digest').sha256).toBe('not-a-digest');
  expect(followed(`?sha256=${CHECKSUM}&sha256=${CHECKSUM}`).sha256).not.toBeUndefined();
});

test('a url nibrun could not fetch a binary from prefills nothing', () => {
  expect(followed('?binary=http://releases.test/v1/my-server').binary).toBeUndefined();
  expect(followed('?binary=https://releases.test/downloads/').binary).toBeUndefined();
});

test('a pinned OCI image and its startup paths survive a deploy link round trip', () => {
  const image = `docker.io/library/busybox@sha256:${CHECKSUM}`;
  const search = defaultStringifySearch({
    image,
    program: '/bin/busybox',
    'working-directory': '/srv',
    binary: BINARY_URL,
  });
  const suggestion = followed(rewritten(search));
  expect(suggestion.image).toEqual({
    reference: image,
    program: '/bin/busybox',
    workingDirectory: '/srv',
  });
  expect(suggestion.binary).toBeUndefined();
});

test('an initial-data URL that cannot name a fetchable archive prefills nothing', () => {
  expect(followed('?initial-data=http://releases.test/data.zip').initialData).toBeUndefined();
  expect(followed('?initial-data=https://releases.test/downloads/').initialData).toBeUndefined();
  expect(followed('?initial-data=').initialData).toBeUndefined();
});

test('a link may ask for everything a deploy configures', () => {
  expect(followed(EVERYTHING)).toEqual(ASKED);
});

test('and asks for the same once the router has written it back', () => {
  expect(followed(rewritten(EVERYTHING))).toEqual(ASKED);
  expect(rewritten(rewritten(EVERYTHING))).toBe(rewritten(EVERYTHING));
});

test('a repeatable parameter written once is that one thing', () => {
  expect(followed('?arg=serve&env=API_KEY')).toMatchObject({
    args: ['serve'],
    environment: [{ name: 'API_KEY', value: '' }],
  });
});

test('a runtime value survives however it was written into the link', () => {
  expect(followed(`?env=URL=${encodeURIComponent(HOSTNAME)}`).environment).toEqual([
    { name: 'URL', value: HOSTNAME },
  ]);
});

test('a value the router could read as JSON is still the text it was', () => {
  const link = '?env=CONFIG={"port":1}';
  expect(followed(rewritten(link)).environment).toEqual([{ name: 'CONFIG', value: '{"port":1}' }]);
});

test('old extra port parameters cannot configure a deployment', () => {
  const link = written('?extra-public-port=true');
  expect(link).not.toHaveProperty('extra-public-port');
  expect(deploySuggestion(link)).not.toHaveProperty('extraPublicPort');
});

test('a name given twice takes its last value', () => {
  expect(followed('?env=REGION=eu&env=REGION=us').environment).toEqual([
    { name: 'REGION', value: 'us' },
  ]);
});

test('a port that is no port is nothing to prefill', () => {
  expect(followed('?port=eight').port).toBeUndefined();
  expect(followed('?port=0').port).toBeUndefined();
});

test('a link that asks for nothing suggests nothing', () => {
  expect(followed('')).toEqual({
    name: undefined,
    binary: undefined,
    sha256: undefined,
    image: undefined,
    initialData: undefined,
    port: undefined,
    args: undefined,
    environment: undefined,
  });
});

test('a link may ask for the form stripped to the binary', () => {
  expect(written('?minimal').minimal).toBe(true);
  expect(written(`${EVERYTHING}&minimal`).minimal).toBe(true);
  expect(written('?minimal=false').minimal).toBe(false);
  expect(written(EVERYTHING).minimal).toBeUndefined();
});

// What the ghost button does: the parameter that stripped the form goes, and the deploy the link
// asked for is still every bit of what the form is holding.
test('and the rest of it survives that parameter going', () => {
  const stripped = written(`${EVERYTHING}&minimal`);
  const configured = defaultStringifySearch({ ...stripped, minimal: undefined });

  expect(written(configured).minimal).toBeUndefined();
  expect(followed(configured)).toEqual(ASKED);
});
