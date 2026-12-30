import { BookOpenIcon, HammerIcon } from 'lucide-react';

export type McpCatalogKind = 'skill' | 'tool';

export function McpCatalogIcon({ kind }: { kind: McpCatalogKind }) {
  const Icon = kind === 'skill' ? BookOpenIcon : HammerIcon;
  return <Icon aria-hidden="true" className="size-6 shrink-0 text-muted-foreground" />;
}
