import type { ImageSource } from '#lib/app-source.ts';

export type InspectedImage = {
  reference: string;
  program: string;
  args: string[];
  workingDirectory: string;
  httpPort?: number;
};

export type ImageDraft = {
  source: ImageSource;
  args: string | undefined;
  port: string | undefined;
};

const DEFAULT_DIRECTORY = '/app';
const MIN_REFERENCE_LENGTH = 2;
const MAX_REFERENCE_LENGTH = 512;

export function imageReferenceToRead(reference: string): string | undefined {
  const trimmed = reference.trim();
  if (
    trimmed.length < MIN_REFERENCE_LENGTH ||
    trimmed.length > MAX_REFERENCE_LENGTH ||
    /\s|:\/\//.test(trimmed)
  ) {
    return undefined;
  }
  return trimmed;
}

export function applyImageInspection({
  current,
  inspection,
  previous,
}: {
  current: ImageDraft;
  inspection: InspectedImage;
  previous: InspectedImage | undefined;
}): ImageDraft {
  return {
    source: {
      kind: 'image',
      reference: inspection.reference,
      program: kept({
        current: current.source.program,
        incoming: inspection.program,
        previous: previous?.program,
        fallback: '',
      }),
      workingDirectory: kept({
        current: current.source.workingDirectory,
        incoming: inspection.workingDirectory,
        previous: previous?.workingDirectory,
        fallback: DEFAULT_DIRECTORY,
      }),
    },
    args: kept({
      current: current.args ?? '',
      incoming: inspection.args.join('\n'),
      previous: previous?.args.join('\n'),
      fallback: '',
    }),
    port: portOf({ current: current.port, inspection, previous }),
  };
}

function kept({
  current,
  incoming,
  previous,
  fallback,
}: {
  current: string;
  incoming: string;
  previous: string | undefined;
  fallback: string;
}): string {
  if (incoming === '') {
    return current;
  }
  const trimmed = current.trim();
  const untouched = trimmed === '' || trimmed === fallback || trimmed === previous;
  return untouched ? incoming : current;
}

function portOf({
  current,
  inspection,
  previous,
}: {
  current: string | undefined;
  inspection: InspectedImage;
  previous: InspectedImage | undefined;
}): string | undefined {
  if (inspection.httpPort === undefined) {
    return current;
  }
  const incoming = String(inspection.httpPort);
  if (current === undefined || current.trim() === '' || current === String(previous?.httpPort)) {
    return incoming;
  }
  return current;
}
