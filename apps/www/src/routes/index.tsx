import { WWW_SITE } from '@repo/global-constants';
import { PageBackdrop } from '@repo/ui/custom/page-backdrop';
import { createFileRoute } from '@tanstack/react-router';
import { Explore } from '#components/explore.tsx';
import { Hero } from '#components/hero.tsx';
import { OpenSource } from '#components/open-source.tsx';
import { Pricing } from '#components/pricing.tsx';
import { SiteHeader } from '#components/site-header.tsx';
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
      <PageBackdrop />
      <main className="mx-auto flex w-full max-w-5xl flex-col items-center px-6">
        <SiteHeader />
        {/* Short of the viewport on purpose: the section below has to peek, or nobody scrolls. */}
        <section className="flex min-h-[78svh] w-full max-w-xl flex-col items-center justify-center pb-16">
          <Hero />
        </section>
        <WhatItActuallyNeeds />
        <WhatYourAppGets />
        <Pricing />
        <OpenSource />
        <Explore />
      </main>
    </>
  );
}
