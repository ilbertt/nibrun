import { WWW_SITE } from '@repo/global-constants';
import { createFileRoute } from '@tanstack/react-router';
import { DeployCta } from '#components/deploy-cta.tsx';
import { Explore } from '#components/explore.tsx';
import { Hero } from '#components/hero.tsx';
import { OpenSource } from '#components/open-source.tsx';
import { Pricing } from '#components/pricing.tsx';
import { SiteHeader } from '#components/site-header.tsx';
import { TryItOut } from '#components/try-it-out.tsx';
import { WhatItActuallyNeeds } from '#components/what-it-actually-needs.tsx';
import { WhatYourAppGets } from '#components/what-your-app-gets.tsx';
import { pageHead } from '#lib/page-head.ts';

export const Route = createFileRoute('/')({
  head: () => pageHead({ path: '/', title: WWW_SITE.title, description: WWW_SITE.description }),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <>
      <div className="launch-header">
        <SiteHeader />
      </div>
      <main>
        <Hero />
        <div className="launch-sections mx-auto flex w-full max-w-5xl flex-col items-center px-6">
          <TryItOut />
          <WhatItActuallyNeeds />
          <WhatYourAppGets />
          <Pricing />
          <OpenSource />
          <Explore />
          <DeployCta />
        </div>
      </main>
    </>
  );
}
