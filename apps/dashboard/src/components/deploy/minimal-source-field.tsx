import { Field, FieldError } from '@repo/ui/components/field';
import { BinaryDropTarget } from '@repo/ui/custom/binary-drop-target';
import { ContainerIcon, FileTerminalIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BINARY_INPUT_ID } from '#components/deploy/binary-drop-zone.tsx';
import { appSourceName, isImageSource } from '#lib/app-source.ts';
import { fetchedUrl, pickedFile } from '#lib/file-source.ts';
import { type DeployFormState, validateBinary } from '#lib/hooks/use-deploy-form.ts';

/**
 * The link carries the deployment settings, so the form can ask for a file or show the pinned
 * source that is already supplied.
 */
export function MinimalSourceField({
  form,
  appName,
}: {
  form: DeployFormState;
  appName: string | undefined;
}) {
  const { api, binaryListeners } = form;

  return (
    <api.Field
      name="binary"
      validators={{ onMount: validateBinary, onChange: validateBinary }}
      listeners={binaryListeners}
    >
      {(field) => {
        const rejected = field.state.value !== undefined && field.state.meta.errors.length > 0;
        const source = field.state.value;
        const image = isImageSource(source);
        const reference = image ? source.reference : fetchedUrl(source);
        return (
          <Field data-invalid={rejected || undefined}>
            {reference === undefined ? (
              <BinaryDropTarget
                inputId={BINARY_INPUT_ID}
                binary={image ? undefined : pickedFile(source)}
                title={invitation(appName)}
                caption={undefined}
                busy={false}
                invalid={rejected}
                onPick={field.handleChange}
              />
            ) : (
              <LinkedSource image={image} name={appSourceName(source)} reference={reference} />
            )}
            {rejected && <FieldError>{field.state.meta.errors[0]}</FieldError>}
          </Field>
        );
      }}
    </api.Field>
  );
}

function LinkedSource({
  image,
  name,
  reference,
}: {
  image: boolean;
  name: string | undefined;
  reference: string;
}) {
  const Icon = image ? ContainerIcon : FileTerminalIcon;
  const label = name ?? (image ? 'the image' : 'the binary');
  return (
    <div className="flex flex-col items-center gap-4 rounded-3xl border border-muted-foreground/25 bg-input/40 px-6 py-16 text-center sm:py-20">
      <Icon className="size-8 text-muted-foreground" />
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="font-medium text-lg sm:text-xl">
          Deploy <span className="font-mono font-semibold">{label}</span>
        </span>
        <span className="wrap-anywhere font-mono text-muted-foreground text-xs">{reference}</span>
      </span>
    </div>
  );
}

// Whoever followed the link compiled one binary for one app, and the link knows which.
function invitation(appName: string | undefined): ReactNode {
  if (appName === undefined) {
    return 'Drop your binary here';
  }
  return (
    <>
      Drop the <span className="font-mono font-semibold">{appName}</span> binary here
    </>
  );
}
