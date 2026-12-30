import { BookOpenIcon, HammerIcon } from 'lucide-react';

export function McpCatalogIcon({ kind }: { kind: 'skill' | 'tool' }) {
  return kind === 'skill' ? (
    <BookOpenIcon
      aria-hidden="true"
      className="size-6 shrink-0 text-amber-700 dark:text-amber-400"
    />
  ) : (
    <HammerIcon aria-hidden="true" className="size-6 shrink-0 text-primary" />
  );
}
