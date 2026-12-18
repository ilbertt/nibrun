import { BadRequestError } from '#lib/errors.ts';
import {
  type PublicImageRegistry,
  publicImageRegistry,
  supportedPublicImageRegistries,
} from '#lib/public-image-registries.ts';

const DIGEST = /^[a-fA-F0-9]{64}$/;
const NAME = /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*$/;
const TAG = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;

export type PublicImageReference = {
  registry: PublicImageRegistry;
  name: string;
  repository: string;
  tag: string | undefined;
  digest: string | undefined;
};

export function parsePublicImageReference(reference: string): PublicImageReference {
  const trimmed = reference.trim();
  if (trimmed.length === 0 || /\s|:\/\//.test(trimmed)) {
    throw new BadRequestError(
      'Enter an image name, tag, or digest. A URL is not an image reference.',
    );
  }
  const pinned = splitDigest(trimmed);
  const tagged = splitTag(pinned.name);
  const located = locate(tagged.name);
  if (!NAME.test(located.name)) {
    throw new BadRequestError(
      'Enter an image name, tag, or digest. A URL is not an image reference.',
    );
  }
  return {
    registry: located.registry,
    name: located.name,
    repository: `${located.registry.name}/${located.name}`,
    tag: pinned.digest === undefined ? tagged.tag : undefined,
    digest: pinned.digest,
  };
}

function splitDigest(reference: string): { name: string; digest: string | undefined } {
  const at = reference.lastIndexOf('@');
  if (at === -1) {
    return { name: reference, digest: undefined };
  }
  const hex = /^sha256:([a-fA-F0-9]{64})$/.exec(reference.slice(at + 1));
  if (hex?.[1] === undefined || !DIGEST.test(hex[1])) {
    throw new BadRequestError('A pinned image uses sha256 and 64 hex characters.');
  }
  return { name: reference.slice(0, at), digest: hex[1].toLowerCase() };
}

function splitTag(reference: string): { name: string; tag: string } {
  const slash = reference.lastIndexOf('/');
  const colon = reference.lastIndexOf(':');
  if (colon === -1 || colon < slash) {
    return { name: reference, tag: 'latest' };
  }
  const tag = reference.slice(colon + 1);
  if (!TAG.test(tag)) {
    throw new BadRequestError('That image tag is not one a registry will answer.');
  }
  return { name: reference.slice(0, colon), tag };
}

function locate(reference: string): { registry: PublicImageRegistry; name: string } {
  const slash = reference.indexOf('/');
  const first = slash === -1 ? reference : reference.slice(0, slash);
  const named = publicImageRegistry(first);
  if (named !== undefined) {
    const name = slash === -1 ? '' : reference.slice(slash + 1);
    if (name.length === 0) {
      throw new BadRequestError('Enter the repository as well as the registry.');
    }
    return { registry: named, name };
  }
  if (first.includes('.') || first.includes(':') || first === 'localhost') {
    throw new BadRequestError(
      `Supported public image registries: ${supportedPublicImageRegistries()}.`,
    );
  }
  const docker = publicImageRegistry('docker.io');
  if (docker === undefined) {
    throw new BadRequestError(
      `Supported public image registries: ${supportedPublicImageRegistries()}.`,
    );
  }
  return {
    registry: docker,
    name: reference.includes('/') ? reference : `library/${reference}`,
  };
}
