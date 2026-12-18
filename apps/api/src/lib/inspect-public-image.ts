import { BadRequestError } from '#lib/errors.ts';
import {
  type PublicImageReference,
  parsePublicImageReference,
} from '#lib/public-image-reference.ts';

const MANIFEST_ACCEPT = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
].join(', ');

const BODY_LIMIT = 1_048_576;
const INDEX_TYPES = new Set([
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
]);

export type InspectedImage = {
  reference: string;
  program: string;
  args: string[];
  workingDirectory: string;
  httpPort: number | undefined;
};

const REQUEST_TIMEOUT_MS = 10_000;
const REDIRECT_STATUS = 300;
const CLIENT_ERROR_STATUS = 400;
const UNAUTHORIZED_STATUS = 401;
const MIN_TCP_PORT = 1;
const MAX_TCP_PORT = 65_535;

export type RegistryRequest = {
  url: URL;
  init: RequestInit;
};

export type RegistryFetch = (request: RegistryRequest) => Promise<Response>;

export async function inspectPublicImage({
  reference,
  fetch,
}: {
  reference: string;
  fetch: RegistryFetch;
}): Promise<InspectedImage> {
  const parsed = parsePublicImageReference(reference);
  const token = new RegistryToken(fetch);
  const listed = await readManifest({ image: parsed, token, digest: parsed.digest });
  const manifest = listed.index
    ? await platformManifest({ image: parsed, token, index: listed.body })
    : listed.body;
  const config = await readConfig({ image: parsed, token, manifest });
  return {
    reference: `${parsed.repository}@sha256:${listed.digest}`,
    ...startupFrom(config),
  };
}

class RegistryToken {
  private value: string | undefined;
  private readonly fetch: RegistryFetch;

  constructor(fetch: RegistryFetch) {
    this.fetch = fetch;
  }

  request(call: RegistryRequest): Promise<Response> {
    return this.fetch(call);
  }

  async get({
    challenge,
    image,
  }: {
    challenge: string | null;
    image: PublicImageReference;
  }): Promise<string> {
    if (this.value !== undefined) {
      return this.value;
    }
    const asked = bearerChallenge(challenge);
    if (asked === undefined || asked.realm.host !== image.registry.authHost) {
      throw new BadRequestError('The registry did not offer a public token for this image.');
    }
    const url = new URL(asked.realm);
    url.searchParams.set('service', asked.service);
    url.searchParams.set('scope', asked.scope);
    const response = await this.fetch({
      url,
      init: { redirect: 'manual', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
    });
    if (!response.ok) {
      throw new BadRequestError('The registry refused a public token for this image.');
    }
    const body = (await response.json()) as { token?: unknown; access_token?: unknown };
    const token = typeof body.token === 'string' ? body.token : body.access_token;
    if (typeof token !== 'string' || token.length === 0) {
      throw new BadRequestError('The registry refused a public token for this image.');
    }
    this.value = token;
    return token;
  }
}

async function readManifest({
  image,
  token,
  digest,
}: {
  image: PublicImageReference;
  token: RegistryToken;
  digest: string | undefined;
}): Promise<{ body: unknown; digest: string; index: boolean }> {
  const ref = digest === undefined ? (image.tag ?? 'latest') : `sha256:${digest}`;
  const response = await registryGet({
    image,
    token,
    path: `/v2/${image.name}/manifests/${ref}`,
    accept: MANIFEST_ACCEPT,
  });
  const pinned = response.headers.get('docker-content-digest');
  const hex =
    pinned === null ? digest : /^sha256:([a-f0-9]{64})$/i.exec(pinned)?.[1]?.toLowerCase();
  if (hex === undefined || (digest !== undefined && hex !== digest)) {
    throw new BadRequestError('The registry did not return a digest that matches this image.');
  }
  const body = await jsonBody(response);
  const mediaType = headerMediaType(response) ?? mediaTypeOf(body);
  return { body, digest: hex, index: INDEX_TYPES.has(mediaType) || hasManifests(body) };
}

async function platformManifest({
  image,
  token,
  index,
}: {
  image: PublicImageReference;
  token: RegistryToken;
  index: unknown;
}): Promise<unknown> {
  const chosen = linuxAmd64(index);
  if (chosen === undefined) {
    throw new BadRequestError('The image has no Linux amd64 manifest.');
  }
  const response = await registryGet({
    image,
    token,
    path: `/v2/${image.name}/manifests/${chosen}`,
    accept: MANIFEST_ACCEPT,
  });
  return jsonBody(response);
}

async function readConfig({
  image,
  token,
  manifest,
}: {
  image: PublicImageReference;
  token: RegistryToken;
  manifest: unknown;
}): Promise<unknown> {
  const digest = configDigest(manifest);
  if (digest === undefined) {
    throw new BadRequestError('The image manifest has no config to read.');
  }
  const response = await registryGet({
    image,
    token,
    path: `/v2/${image.name}/blobs/${digest}`,
    accept: 'application/octet-stream',
  });
  return jsonBody(response);
}

async function registryGet({
  image,
  token,
  path,
  accept,
}: {
  image: PublicImageReference;
  token: RegistryToken;
  path: string;
  accept: string;
}): Promise<Response> {
  const url = new URL(path, image.registry.origin);
  const first = await token.request({
    url,
    init: {
      headers: { accept },
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  });
  if (first.status !== UNAUTHORIZED_STATUS) {
    return refused(first);
  }
  const bearer = await token.get({
    challenge: first.headers.get('www-authenticate'),
    image,
  });
  return refused(
    await token.request({
      url,
      init: {
        headers: { accept, authorization: `Bearer ${bearer}` },
        redirect: 'manual',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    }),
  );
}

function refused(response: Response): Response {
  if (response.status >= REDIRECT_STATUS && response.status < CLIENT_ERROR_STATUS) {
    throw new BadRequestError('The registry redirected, which nibrun will not follow.');
  }
  if (!response.ok) {
    throw new BadRequestError(`The registry answered ${response.status} for this image.`);
  }
  return response;
}

function bearerChallenge(
  header: string | null,
): { realm: URL; service: string; scope: string } | undefined {
  if (header === null || !header.toLowerCase().startsWith('bearer ')) {
    return undefined;
  }
  const realm = /realm="(https:\/\/[^"]+)"/i.exec(header)?.[1];
  const service = /service="([^"]+)"/i.exec(header)?.[1];
  const scope = /scope="([^"]+)"/i.exec(header)?.[1];
  if (realm === undefined || service === undefined || scope === undefined) {
    return undefined;
  }
  return { realm: new URL(realm), service, scope };
}

async function jsonBody(response: Response): Promise<unknown> {
  const length = Number(response.headers.get('content-length') ?? 0);
  if (length > BODY_LIMIT) {
    throw new BadRequestError('The image config is larger than nibrun will read.');
  }
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > BODY_LIMIT) {
    throw new BadRequestError('The image config is larger than nibrun will read.');
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

function startupFrom(document: unknown): Omit<InspectedImage, 'reference'> {
  const config = record(record(document)?.config);
  const command = commandOf(config);
  const program = command[0];
  return {
    program: program?.startsWith('/') ? program : '',
    args: program?.startsWith('/') ? command.slice(1) : [],
    workingDirectory: absolute(config?.WorkingDir),
    httpPort: exposedPort(config?.ExposedPorts),
  };
}

function commandOf(config: Record<string, unknown> | undefined): string[] {
  const entry = stringList(config?.Entrypoint);
  const cmd = stringList(config?.Cmd);
  return entry.length > 0 ? [...entry, ...cmd] : cmd;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : [];
}

function absolute(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.includes('\u0000')
    ? value
    : '';
}

function lowest(ports: number[]): number | undefined {
  let chosen = ports[0];
  for (const port of ports.slice(1)) {
    if (chosen === undefined || port < chosen) {
      chosen = port;
    }
  }
  return chosen;
}

function exposedPort(value: unknown): number | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const ports = Object.keys(value)
    .map((key) => /^(\d+)\/tcp$/.exec(key)?.[1])
    .filter((port) => port !== undefined)
    .map(Number)
    .filter((port) => port >= MIN_TCP_PORT && port <= MAX_TCP_PORT);
  return lowest(ports);
}

function linuxAmd64(index: unknown): string | undefined {
  const manifests = record(index)?.manifests;
  if (!Array.isArray(manifests)) {
    return undefined;
  }
  const matches = manifests.filter((item) => {
    const platform = record(item)?.platform;
    return record(platform)?.os === 'linux' && record(platform)?.architecture === 'amd64';
  });
  const plain = matches.find((item) => record(record(item)?.platform)?.variant === undefined);
  const digest = record(plain ?? matches[0])?.digest;
  return typeof digest === 'string' && /^sha256:[a-f0-9]{64}$/i.test(digest) ? digest : undefined;
}

function configDigest(manifest: unknown): string | undefined {
  const digest = record(record(manifest)?.config)?.digest;
  return typeof digest === 'string' && /^sha256:[a-f0-9]{64}$/i.test(digest) ? digest : undefined;
}

function headerMediaType(response: Response): string | undefined {
  return response.headers.get('content-type')?.split(';', 1)[0]?.trim();
}

function mediaTypeOf(body: unknown): string {
  const mediaType = record(body)?.mediaType;
  return typeof mediaType === 'string' ? mediaType : '';
}

function hasManifests(body: unknown): boolean {
  return Array.isArray(record(body)?.manifests) && record(record(body)?.config) === undefined;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}
