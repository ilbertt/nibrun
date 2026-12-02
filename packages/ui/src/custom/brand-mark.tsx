import { PRODUCT_NAME } from '@repo/global-constants';
import { NibrunMark } from '@repo/ui/custom/nibrun-mark';

export function BrandMark() {
  return (
    <span className="inline-flex items-center gap-1.5 self-center whitespace-nowrap font-bold text-2xl leading-none tracking-[-0.065em]">
      <NibrunMark className="size-8" />
      {PRODUCT_NAME}
    </span>
  );
}
