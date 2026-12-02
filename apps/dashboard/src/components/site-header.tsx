import { Button } from '@repo/ui/components/button';
import { BrandMark } from '@repo/ui/custom/brand-mark';
import { Link } from '@tanstack/react-router';
import { SystemStatusBadge } from '#components/system-status-badge.tsx';
import { UserMenu } from '#components/user-menu.tsx';
import { Route as AppsRoute } from '#routes/(dashboard)/apps/index.tsx';
import { Route as IndexRoute } from '#routes/(dashboard)/index.tsx';

export function SiteHeader() {
  return (
    <header className="flex h-16 shrink-0 items-center border-border/50 border-b bg-card">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 md:px-6">
        <Link to={IndexRoute.to}>
          <BrandMark />
        </Link>
        <nav>
          <Button variant="ghost" size="sm" render={<Link to={AppsRoute.to} />}>
            Apps
          </Button>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <SystemStatusBadge />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
