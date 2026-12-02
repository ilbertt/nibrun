import { PRODUCT_NAME } from '@repo/global-constants';

export function BrandMark() {
  return (
    <span className="self-center whitespace-nowrap font-bold text-3xl leading-none tracking-[-0.065em]">
      {PRODUCT_NAME}
    </span>
  );
}
