import { BrandMark } from '@repo/ui/custom/brand-mark';
import { NibrunMark } from '@repo/ui/custom/nibrun-mark';
import { Link } from '@tanstack/react-router';

export function HomeLink() {
  return (
    <Link
      to="/"
      aria-label="nibrun home"
      className="w-fit rounded-md transition-opacity hover:opacity-80"
    >
      <span className="hidden sm:inline-flex">
        <BrandMark />
      </span>
      <NibrunMark className="size-8 sm:hidden" />
    </Link>
  );
}
