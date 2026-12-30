export const SHELL_INSTALL_PLATFORMS = ['darwin-arm64', 'linux-x64', 'linux-arm64'] as const;

export const RELEASE_PLATFORMS = [
  ...SHELL_INSTALL_PLATFORMS,
  'windows-x64',
  'windows-arm64',
] as const;

export type ReleasePlatform = (typeof RELEASE_PLATFORMS)[number];
