import { createHash } from 'node:crypto';
import type { DeployPreset } from '#presets.ts';

const REQUEST_TIMEOUT_MS = 120_000;
const RELEASE_DOWNLOAD_PATH = /^\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/([^/]+)$/;
const SQUARESPHERE_FORGEJO_ORIGIN = 'https://git.assilvestrar.club';
const SHA256_DIGEST = /^sha256:([0-9a-f]{64})$/;

const BUGSTAGE_RELEASE_PATH = /^\/meta\/bugstage\/bugstage\/download\/([^/]+)\/([^/]+)$/;
const POCKETBASE_RELEASE_PATH = /^\/meta\/pocketbase\/pocketbase\/download\/([^/]+)\/([^/]+)$/;
const STABLE_TAG = /^v\d+\.\d+\.\d+$/;

type UpdateArtifact = { url: URL; field: 'binary' | 'initial-data' };

export type PresetPin = Pick<DeployPreset, 'version'> & {
  binary: string;
  sha256: string | undefined;
  'initial-data'?: string | undefined;
};

export type PresetUpdate = {
  slug: string;
  previous: PresetPin;
  next: PresetPin;
  releaseUrl: string;
};

export type Release = {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  published_at: string;
  html_url: string;
  assets: { name: string; browser_download_url: string; digest?: string | null }[];
};

type UpdateOptions = {
  slug: string;
  preset: DeployPreset;
  request: (url: string) => Promise<Response>;
};

export async function findUpdate(options: UpdateOptions): Promise<PresetUpdate | undefined> {
  const { preset, slug } = options;
  if (preset.deployLink.image !== undefined) {
    return undefined;
  }
  if (!preset.deployLink.binary) {
    throw new Error(`No binary URL for ${slug}`);
  }
  const previous = {
    version: preset.version,
    binary: preset.deployLink.binary,
    sha256: preset.deployLink.sha256,
    'initial-data': preset.deployLink['initial-data'],
  };
  const artifact = updateArtifact(previous);
  if (!artifact) {
    return undefined;
  }
  const apiBase = releaseApiBase(artifact.url);
  if (apiBase !== undefined) {
    return await findHostedReleaseUpdate({ ...options, previous, artifact, apiBase });
  }
  if (
    artifact.url.origin === 'https://ganigeorgiev.com' &&
    BUGSTAGE_RELEASE_PATH.test(artifact.url.pathname)
  ) {
    return findBugStageUpdate({ ...options, previous });
  }
  if (
    artifact.url.origin === 'https://ganigeorgiev.com' &&
    POCKETBASE_RELEASE_PATH.test(artifact.url.pathname)
  ) {
    return findPocketBaseUpdate({ ...options, previous, binary: artifact.url });
  }
  return findDrizzleUpdate({ ...options, previous });
}

function updateArtifact(previous: PresetPin): UpdateArtifact | undefined {
  const binary: UpdateArtifact = { url: new URL(previous.binary), field: 'binary' };
  if (previous['initial-data'] !== undefined && previous['initial-data'] !== previous.binary) {
    const url = new URL(previous['initial-data']);
    if (releaseTag(url) === previous.version) {
      return { url, field: 'initial-data' };
    }
    if (releaseTag(binary.url) !== previous.version) {
      return undefined;
    }
  }
  return previous.sha256 === undefined ? undefined : binary;
}

function releaseApiBase(url: URL): string | undefined {
  if (url.hostname === 'github.com') {
    return 'https://api.github.com';
  }
  if (url.origin === SQUARESPHERE_FORGEJO_ORIGIN) {
    return `${url.origin}/api/v1`;
  }
}

function releaseTag(url: URL): string | undefined {
  const tag =
    releaseApiBase(url) === undefined ? undefined : RELEASE_DOWNLOAD_PATH.exec(url.pathname)?.[2];
  return tag === undefined ? undefined : decodeURIComponent(tag);
}

async function findHostedReleaseUpdate(
  options: UpdateOptions & { previous: PresetPin; artifact: UpdateArtifact; apiBase: string },
) {
  const { previous, request, slug, artifact, apiBase } = options;
  const { url } = artifact;
  const [, repository, tag, encodedName] = RELEASE_DOWNLOAD_PATH.exec(url.pathname) ?? [];
  if (repository === undefined || tag === undefined || encodedName === undefined) {
    throw new Error(`Unsupported release URL: ${url}`);
  }
  if (decodeURIComponent(tag) !== previous.version) {
    throw new Error(`Version and release tag disagree for ${slug}`);
  }
  const endpoint = `${apiBase}/repos/${repository}/releases`;
  const name = decodeURIComponent(encodedName);
  const releaseOptions = { endpoint, tag, request };
  const latest =
    url.hostname === 'github.com'
      ? await findNewerGitHubRelease(releaseOptions)
      : await findNewerForgejoRelease(releaseOptions);
  if (!latest) {
    return undefined;
  }
  const expectedName = updatedAssetName({ name, previous, latest });
  const asset = latest.assets.find((candidate) => candidate.name === expectedName);
  if (!asset) {
    throw new Error(`${latest.tag_name} has no asset named ${expectedName}`);
  }
  return {
    slug,
    previous,
    next: await nextReleasePin({ previous, latest, asset, request, field: artifact.field }),
    releaseUrl: latest.html_url,
  };
}

type HostedReleaseOptions = {
  endpoint: string;
  tag: string;
  request: UpdateOptions['request'];
};

async function findNewerForgejoRelease(
  options: HostedReleaseOptions,
): Promise<Release | undefined> {
  const { endpoint, request, tag } = options;
  const latest = (await (await request(`${endpoint}/latest`)).json()) as Release;
  if (latest.tag_name === decodeURIComponent(tag) || latest.draft || latest.prerelease) {
    return undefined;
  }
  const current = (await (await request(`${endpoint}/tags/${tag}`)).json()) as Release;
  return Date.parse(latest.published_at) > Date.parse(current.published_at) ? latest : undefined;
}

async function findNewerGitHubRelease(options: HostedReleaseOptions): Promise<Release | undefined> {
  const { endpoint, request, tag } = options;
  const releases = (await (await request(`${endpoint}?per_page=100`)).json()) as Release[];
  const currentTag = decodeURIComponent(tag);
  const current =
    releases.find((release) => release.tag_name === currentTag) ??
    ((await (await request(`${endpoint}/tags/${tag}`)).json()) as Release);
  const currentPublishedAt = Date.parse(current.published_at);
  let newest: Release | undefined;
  for (const release of releases) {
    if (release.draft || (release.prerelease && !current.prerelease)) {
      continue;
    }
    const publishedAt = Date.parse(release.published_at);
    if (
      publishedAt > currentPublishedAt &&
      isNewerVersion({ candidate: release.tag_name, current: currentTag }) &&
      (!newest || publishedAt > Date.parse(newest.published_at))
    ) {
      newest = release;
    }
  }
  return newest;
}

function isNewerVersion(options: { candidate: string; current: string }): boolean {
  const { candidate, current } = options;
  const nextVersion = candidate.replace(/^(v?\d+\.\d+)$/, '$1.0');
  const currentVersion = current.replace(/^(v?\d+\.\d+)$/, '$1.0');
  if (
    !Bun.semver.satisfies(nextVersion, nextVersion) ||
    !Bun.semver.satisfies(currentVersion, currentVersion)
  ) {
    return candidate !== current;
  }
  return Bun.semver.order(nextVersion, currentVersion) > 0;
}

async function nextReleasePin(options: {
  previous: PresetPin;
  latest: Release;
  asset: Release['assets'][number];
  request: UpdateOptions['request'];
  field: UpdateArtifact['field'];
}): Promise<PresetPin> {
  const { previous, latest, asset, request, field } = options;
  if (field === 'initial-data') {
    return { ...previous, version: latest.tag_name, 'initial-data': asset.browser_download_url };
  }
  const digest = asset.digest?.match(SHA256_DIGEST)?.[1];
  if (asset.digest && !digest) {
    throw new Error(`Unsupported asset digest: ${asset.digest}`);
  }
  return {
    ...previous,
    version: latest.tag_name,
    binary: asset.browser_download_url,
    'initial-data':
      previous['initial-data'] === previous.binary
        ? asset.browser_download_url
        : previous['initial-data'],
    sha256: digest ?? (await downloadChecksum({ request, url: asset.browser_download_url })),
  };
}

export function updatedAssetName(options: {
  name: string;
  previous: PresetPin;
  latest: Pick<Release, 'tag_name'>;
}): string {
  const { name, previous, latest } = options;
  const placeholder = '{version}';
  const tagPlaceholder = '{tag}';
  return name
    .replaceAll(previous.version, tagPlaceholder)
    .replaceAll(previous.version.replace(/^v/, ''), placeholder)
    .replaceAll(tagPlaceholder, latest.tag_name)
    .replaceAll(placeholder, latest.tag_name.replace(/^v/, ''));
}

async function findBugStageUpdate(options: UpdateOptions & { previous: PresetPin }) {
  const { previous, request, slug } = options;
  const pinned = new URL(previous.binary);
  const [, tag, name] = BUGSTAGE_RELEASE_PATH.exec(pinned.pathname) ?? [];
  if (tag !== previous.version || name === undefined) {
    throw new Error(`Version and release tag disagree for ${slug}`);
  }
  const endpoint = new URL('/api/collections/releases/records', pinned);
  endpoint.search = new URLSearchParams({
    filter:
      '(draft=false && channel.name="default" && channel.repository.name="bugstage" && channel.repository.project.name="bugstage")',
    sort: '-semver',
    fields: 'tag,files',
    perPage: '1',
  }).toString();
  const { items } = (await (await request(endpoint.href)).json()) as {
    items: { tag: string; files: string[] }[];
  };
  const latest = items[0];
  if (!latest || !STABLE_TAG.test(latest.tag)) {
    throw new Error('Expected a stable BugStage release on the default channel');
  }
  if (!Bun.semver.satisfies(latest.tag, `>${previous.version}`)) {
    return undefined;
  }
  const asset = updatedAssetName({ name, previous, latest: { tag_name: latest.tag } });
  if (!latest.files.includes(asset)) {
    throw new Error(`${latest.tag} has no asset named ${asset}`);
  }
  const binary = new URL(`../${latest.tag}/${asset}`, pinned).href;
  return {
    slug,
    previous,
    next: {
      ...previous,
      version: latest.tag,
      binary,
      sha256: await downloadChecksum({ request, url: binary }),
    },
    releaseUrl: new URL('/bugstage/bugstage/releases', pinned).href,
  };
}

async function findPocketBaseUpdate(
  options: UpdateOptions & { previous: PresetPin; binary: URL },
): Promise<PresetUpdate | undefined> {
  const { preset, previous, binary, request, slug } = options;
  const page = await (await request('https://pocketbase.io/docs/')).text();
  const latest = pocketBaseDownload({ page, previous, binary });
  if (!Bun.semver.satisfies(latest.version, `>${previous.version}`)) {
    return undefined;
  }
  const manifestUrl = new URL('checksums.txt', latest.binary);
  const manifest = await (await request(manifestUrl.href)).text();
  const sha256 = manifest
    .split(/\r?\n/)
    .map((line) => /^([0-9a-f]{64})[ \t]+\*?(\S+)$/.exec(line))
    .find((match) => match?.[2] === latest.filename)?.[1];
  if (sha256 === undefined) {
    throw new Error(`No SHA-256 checksum for ${latest.filename} in ${manifestUrl}`);
  }
  return {
    slug,
    previous,
    next: { ...previous, version: latest.version, binary: latest.binary, sha256 },
    releaseUrl: `${preset.projectUrl}/releases`,
  };
}

function pocketBaseDownload(options: { page: string; previous: PresetPin; binary: URL }) {
  const { page, previous, binary } = options;
  const base = new URL('../', binary).href;
  const name = binary.pathname.slice(binary.pathname.lastIndexOf('/') + 1);
  const downloads = new Map<string, { version: string; binary: string; filename: string }>();
  for (const [, href] of page.matchAll(/\bhref="([^"]+)"/g)) {
    if (!href?.startsWith(base)) {
      continue;
    }
    const [version] = href.slice(base.length).split('/');
    if (version === undefined || !STABLE_TAG.test(version)) {
      continue;
    }
    const filename = updatedAssetName({ name, previous, latest: { tag_name: version } });
    if (href === `${base}${version}/${filename}`) {
      downloads.set(href, { version, binary: href, filename });
    }
  }
  const [download] = downloads.values();
  if (downloads.size !== 1 || download === undefined) {
    throw new Error('Expected one current PocketBase Linux amd64 download');
  }
  return download;
}

async function findDrizzleUpdate(options: UpdateOptions & { previous: PresetPin }) {
  const { preset, previous, request, slug } = options;
  if (preset.projectUrl !== 'https://gateway.drizzle.team') {
    throw new Error(`Unsupported release source: ${preset.projectUrl}`);
  }
  const releaseUrl = `${preset.projectUrl}/docs/binary`;
  const page = await (await request(releaseUrl)).text();
  const links = [
    ...page.matchAll(/https:\/\/[^\s<>"']+\/drizzle-gateway-(\d+\.\d+\.\d+)-linux-x64/g),
  ];
  const downloads = new Map(links.map((match) => [match[1]!, match[0]]));
  if (downloads.size !== 1) {
    throw new Error('Expected one current Drizzle Gateway Linux x64 download');
  }
  const [version, binary] = [...downloads.entries()][0]!;
  if (!Bun.semver.satisfies(version, `>${previous.version.replace(/^v/, '')}`)) {
    return undefined;
  }
  return {
    slug,
    previous,
    next: {
      version: `v${version}`,
      binary,
      sha256: await downloadChecksum({ request, url: binary }),
    },
    releaseUrl,
  };
}

async function downloadChecksum(options: {
  request: UpdateOptions['request'];
  url: string;
}): Promise<string> {
  const response = await options.request(options.url);
  if (!response.body) {
    throw new Error(`No download body: ${options.url}`);
  }
  const hash = createHash('sha256');
  for await (const chunk of response.body) {
    hash.update(chunk);
  }
  return hash.digest('hex');
}

export async function requestRelease(input: Parameters<typeof fetch>[0]): Promise<Response> {
  const url = new URL(String(input));
  const headers = new Headers();
  if (url.hostname === 'api.github.com') {
    headers.set('Accept', 'application/vnd.github+json');
    headers.set('X-GitHub-Api-Version', '2026-03-10');
    if (process.env.GITHUB_TOKEN) {
      headers.set('Authorization', `Bearer ${process.env.GITHUB_TOKEN}`);
    }
  }
  const response = await fetch(input, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  return response;
}
