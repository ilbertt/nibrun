const PUBLIC_IMAGE_REGISTRIES = {
  'docker.io': { origin: 'https://registry-1.docker.io', authHost: 'auth.docker.io' },
  'ghcr.io': { origin: 'https://ghcr.io', authHost: 'ghcr.io' },
  'quay.io': { origin: 'https://quay.io', authHost: 'quay.io' },
  'public.ecr.aws': { origin: 'https://public.ecr.aws', authHost: 'public.ecr.aws' },
} as const;

export type PublicImageRegistryName = keyof typeof PUBLIC_IMAGE_REGISTRIES;

export type PublicImageRegistry = (typeof PUBLIC_IMAGE_REGISTRIES)[PublicImageRegistryName] & {
  name: PublicImageRegistryName;
};

export function publicImageRegistry(host: string): PublicImageRegistry | undefined {
  if (!Object.hasOwn(PUBLIC_IMAGE_REGISTRIES, host)) {
    return undefined;
  }
  const name = host as PublicImageRegistryName;
  return { name, ...PUBLIC_IMAGE_REGISTRIES[name] };
}

export function supportedPublicImageRegistries(): string {
  return Object.keys(PUBLIC_IMAGE_REGISTRIES).join(', ');
}
