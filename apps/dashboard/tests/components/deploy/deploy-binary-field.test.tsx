import { expect, test } from 'bun:test';
import { FieldApi, useForm } from '@tanstack/react-form';
import { renderToStaticMarkup } from 'react-dom/server';
import { emptyImageSource, type ImageSource } from '#lib/app-source.ts';
import type { DeployFormApi, DeployFormValues } from '#lib/hooks/use-deploy-form.ts';
import { setupBrowserLocation } from '#tests/support/browser.ts';

setupBrowserLocation();
const { DeployBinaryField } = await import('#components/deploy/deploy-binary-field.tsx');
const { validateBinary } = await import('#lib/hooks/use-deploy-form.ts');

const DEFAULT_VALUES: DeployFormValues = {
  access: undefined,
  binary: undefined,
  name: '',
  port: undefined,
  args: undefined,
  environment: undefined,
  initialData: undefined,
};

function ImageDraft({ value }: { value: ImageSource }) {
  const api: DeployFormApi = useForm({ defaultValues: DEFAULT_VALUES });
  const source = new FieldApi({
    form: api,
    name: 'binary',
    validators: { onChange: validateBinary },
  });
  source.mount();
  source.handleChange(value);
  return (
    <>
      <DeployBinaryField
        form={{
          api,
          binaryListeners: {},
          locked: false,
          replacing: undefined,
          targetResolved: true,
          defaultPort: '3000',
          defaultArgs: '',
        }}
      />
      <button type="submit" disabled={!api.state.canSubmit}>
        Deploy
      </button>
    </>
  );
}

test('switching to an empty image draft keeps the form neutral and blocks submission', () => {
  const markup = renderToStaticMarkup(<ImageDraft value={emptyImageSource()} />);
  expect(markup).toContain('Image reference');
  expect(markup).toContain('disabled="">Deploy</button>');
  expect(markup).not.toContain('aria-invalid="true"');
  expect(markup).not.toContain('data-slot="field-error"');
});

test('a tag is not an error while its startup can be read from the image', () => {
  const value = { ...emptyImageSource(), reference: 'docker.io/library/busybox:latest' };
  const markup = renderToStaticMarkup(<ImageDraft value={value} />);
  expect(markup).not.toContain('aria-invalid="true"');
});

test('a URL is still refused as an image reference', () => {
  const value = { ...emptyImageSource(), reference: 'https://example.com/app' };
  const markup = renderToStaticMarkup(<ImageDraft value={value} />);
  expect(markup).toContain('aria-invalid="true"');
});
