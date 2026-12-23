import { Field, FieldError, FieldLabel } from '@repo/ui/components/field';
import { useStore } from '@tanstack/react-form';
import { BINARY_INPUT_ID } from '#components/deploy/binary-drop-zone.tsx';
import { BinarySourcePicker } from '#components/deploy/binary-source-picker.tsx';
import { appSourceHasInput, isImageSource } from '#lib/app-source.ts';
import {
  type DeployFormState,
  validateBinary,
  validateKeptBinary,
} from '#lib/hooks/use-deploy-form.ts';
import { useImageInspection } from '#lib/hooks/use-image-inspection.ts';
import { imageReferenceToRead } from '#lib/image-inspection.ts';

export function DeployBinaryField({ form }: { form: DeployFormState }) {
  const { api, binaryListeners, locked } = form;
  const source = useStore(api.store, (state) => state.values.binary);
  const args = useStore(api.store, (state) => state.values.args);
  const port = useStore(api.store, (state) => state.values.port);
  const reading = useImageInspection({
    source: isImageSource(source) ? source : undefined,
    args,
    port,
    onDraft: (draft) => {
      api.setFieldValue('binary', draft.source);
      api.setFieldValue('args', draft.args);
      api.setFieldValue('port', draft.port);
    },
  });
  // Whether a binary is required is asked of the form at mount, and answered again only when the
  // field changes — so it is read off the app this deploy targets rather than off the summary of
  // it, which arrives later and would leave a field the owner can fill refusing to be left empty.
  const validate = locked ? validateKeptBinary : validateBinary;

  return (
    <api.Field
      name="binary"
      validators={{ onMount: validate, onChange: validate }}
      listeners={binaryListeners}
    >
      {(field) => {
        const waiting = imageWaiting(field.state.value);
        const rejected =
          !waiting && appSourceHasInput(field.state.value) && field.state.meta.errors.length > 0;
        return (
          <Field data-invalid={rejected || undefined}>
            <FieldLabel htmlFor={BINARY_INPUT_ID}>App source</FieldLabel>
            <BinarySourcePicker
              value={field.state.value}
              invalid={rejected}
              keeping={locked}
              onChange={field.handleChange}
              imageStatus={reading}
            />
            {rejected && <FieldError>{field.state.meta.errors[0]}</FieldError>}
          </Field>
        );
      }}
    </api.Field>
  );
}

function imageWaiting(source: Parameters<typeof isImageSource>[0]): boolean {
  return (
    isImageSource(source) &&
    imageReferenceToRead(source.reference) !== undefined &&
    source.program.trim() === ''
  );
}
