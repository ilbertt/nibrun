import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { BinarySourcePicker } from '#components/deploy/binary-source-picker.tsx';
import { ImageSourceFields } from '#components/deploy/image-source-fields.tsx';
import { imageSource } from '#tests/support/image-source.ts';

function ignoreChange(): void {}

test('the deploy picker offers container images before sign-in', () => {
  const markup = renderToStaticMarkup(
    <BinarySourcePicker
      value={undefined}
      invalid={false}
      keeping={false}
      onChange={ignoreChange}
      imageStatus={undefined}
    />,
  );
  expect(markup).toContain('Container image');
});

test('image fields expose explicit startup paths and the pinned source', () => {
  const markup = renderToStaticMarkup(
    <ImageSourceFields
      value={imageSource()}
      invalid={false}
      onChange={ignoreChange}
      status={undefined}
    />,
  );
  expect(markup).toContain(imageSource().reference);
  expect(markup).toContain('value="/bin/busybox"');
  expect(markup).toContain('value="/app"');
  expect(markup).toContain('for="deploy-image-program"');
  expect(markup).toContain('for="deploy-image-directory"');
  expect(markup).toContain('unprivileged user');
});
