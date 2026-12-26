import { unwrap } from '@repo/api-client/unwrap';
import { useEffect, useRef, useState } from 'react';
import { api } from '#lib/api.ts';
import type { ImageSource } from '#lib/app-source.ts';
import {
  applyImageInspection,
  type InspectedImage,
  imageReferenceToRead,
} from '#lib/image-inspection.ts';

const READ_DELAY_MS = 400;

export function useImageInspection({
  source,
  args,
  port,
  onDraft,
}: {
  source: ImageSource | undefined;
  args: string | undefined;
  port: string | undefined;
  onDraft: (draft: {
    source: ImageSource;
    args: string | undefined;
    port: string | undefined;
  }) => void;
}): string | undefined {
  const [status, setStatus] = useState<string | undefined>(undefined);
  const previous = useRef<InspectedImage | undefined>(undefined);
  const onDraftRef = useRef(onDraft);
  onDraftRef.current = onDraft;

  useEffect(() => {
    const image = source;
    const reference = image === undefined ? undefined : imageReferenceToRead(image.reference);
    if (
      image === undefined ||
      reference === undefined ||
      previous.current?.reference === reference
    ) {
      setStatus(undefined);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void readAndApply({
        reference,
        source: image,
        args,
        port,
        signal: controller.signal,
        previous: previous.current,
        onDraft: ({ draft, inspection }) => {
          previous.current = inspection;
          onDraftRef.current(draft);
          setStatus(undefined);
        },
        onError: (message) => setStatus(message),
        onReading: () => setStatus('Reading the image…'),
      });
    }, READ_DELAY_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [source, args, port]);

  return status;
}

async function readAndApply({
  reference,
  source,
  args,
  port,
  signal,
  previous,
  onDraft,
  onError,
  onReading,
}: {
  reference: string;
  source: ImageSource;
  args: string | undefined;
  port: string | undefined;
  signal: AbortSignal;
  previous: InspectedImage | undefined;
  onDraft: (applied: {
    draft: { source: ImageSource; args: string | undefined; port: string | undefined };
    inspection: InspectedImage;
  }) => void;
  onError: (message: string) => void;
  onReading: () => void;
}): Promise<void> {
  onReading();
  try {
    const inspection = unwrap(
      await api.api.images.inspect.get({ query: { reference }, fetch: { signal } }),
    );
    if (signal.aborted) {
      return;
    }
    onDraft({
      draft: applyImageInspection({ current: { source, args, port }, inspection, previous }),
      inspection,
    });
  } catch (error) {
    if (!signal.aborted) {
      onError(error instanceof Error ? error.message : 'The image could not be read.');
    }
  }
}
