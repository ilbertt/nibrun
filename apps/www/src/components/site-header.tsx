import { trackEvent } from '@repo/analytics';
import { Button } from '@repo/ui/components/button';
import { Link } from '@tanstack/react-router';
import { DashboardLink } from '#components/dashboard-link.tsx';
import { GithubStarLink } from '#components/github-star-link.tsx';
import { HomeLink } from '#components/home-link.tsx';

// Equal outer columns are what hold the middle one to the centre of the page, and they cost the
// width of the wider side twice — which a phone does not have. Below `sm` the middle takes the
// free space instead, and only the pair at the end stays pinned to it.
export function SiteHeader({ spacing }: { readonly spacing: 'compact' | 'roomy' }) {
  return (
    <header
      className={`grid w-full grid-cols-[auto_1fr_auto] items-center gap-1 pt-5 pb-8 sm:grid-cols-[1fr_auto_1fr] ${spacing === 'roomy' ? 'sm:pb-32' : ''}`}
    >
      <HomeLink />
      <div className="flex items-center justify-center gap-1">
        {/* Below `sm` the labels leave the header. Logo, star and dashboard already fill a
            phone; Apps, Blog and Pricing stay in the footer and on the page. */}
        <Button
          variant="ghost"
          size="sm"
          className="hidden sm:inline-flex"
          render={<Link to="/apps" search={{ category: undefined }} />}
        >
          Apps
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="hidden sm:inline-flex"
          render={<Link to="/blog" />}
        >
          Blog
        </Button>
        {/* Routed to the page rather than the fragment alone: this header is on the blog too, and
            a bare `#pricing` there is a link to nothing. */}
        <Button
          variant="ghost"
          size="sm"
          className="hidden sm:inline-flex"
          render={<Link to="/" hash="pricing" />}
          onClick={() =>
            trackEvent({ name: 'pricing_link_clicked', data: { cta_placement: 'header' } })
          }
        >
          Pricing
        </Button>
      </div>
      <div className="flex items-center justify-end gap-1">
        <GithubStarLink />
        <DashboardLink />
      </div>
    </header>
  );
}
