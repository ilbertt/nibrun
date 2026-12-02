import { type DeployableArtifact, imageFromReference } from '@repo/app-operations';
import { type DeploySuggestion, refusedChecksum, refusedUrl } from '@repo/deploy-link';
import { type FileSource, fetchedFile, pickedFile, sourceName } from '#lib/file-source.ts';

export type ImageSource = {
  kind: 'image';
  reference: string;
  program: string;
  workingDirectory: string;
};

export type AppSource = FileSource | ImageSource;

export function isImageSource(source: AppSource | undefined): source is ImageSource {
  return source !== undefined && 'kind' in source;
}

export function emptyImageSource(): ImageSource {
  return { kind: 'image', reference: '', program: '', workingDirectory: '/app' };
}

export function appSourceHasInput(source: AppSource | undefined): boolean {
  if (!isImageSource(source)) {
    return source !== undefined;
  }
  const empty = emptyImageSource();
  return (
    source.reference !== empty.reference ||
    source.program !== empty.program ||
    source.workingDirectory !== empty.workingDirectory
  );
}

export function suggestedAppSource(
  suggestion: DeploySuggestion | undefined,
): AppSource | undefined {
  if (suggestion?.image !== undefined) {
    const defaults = emptyImageSource();
    const { reference, program, workingDirectory } = suggestion.image;
    return {
      kind: defaults.kind,
      reference,
      program: program ?? defaults.program,
      workingDirectory: workingDirectory ?? defaults.workingDirectory,
    };
  }
  return suggestion?.binary === undefined
    ? undefined
    : { url: suggestion.binary, sha256: suggestion.sha256 };
}

export function appSourceName(source: AppSource | undefined): string | undefined {
  return isImageSource(source)
    ? source.reference.split('@')[0]?.split('/').at(-1) || undefined
    : sourceName(source);
}

export function appSourceRefusal(source: AppSource | undefined): string | undefined {
  if (source === undefined) {
    return 'Choose an app source to deploy.';
  }
  if (isImageSource(source)) {
    try {
      imageFromReference(source);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : 'Enter valid image startup settings.';
    }
  }
  const fetched = fetchedFile(source);
  return fetched === undefined
    ? undefined
    : (refusedUrl(fetched.url) ?? refusedChecksum(fetched.sha256));
}

export function deployableAppSource(source: AppSource): DeployableArtifact | undefined {
  if (appSourceRefusal(source) !== undefined) {
    return undefined;
  }
  if (isImageSource(source)) {
    return imageFromReference(source);
  }
  const fetched = fetchedFile(source);
  if (fetched !== undefined) {
    return { url: fetched.url, sha256: fetched.sha256 };
  }
  const file = pickedFile(source);
  return file === undefined ? undefined : { name: file.name, body: file };
}
