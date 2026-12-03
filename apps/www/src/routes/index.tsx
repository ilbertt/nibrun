import { WWW_SITE } from '@repo/global-constants';
import { createFileRoute } from '@tanstack/react-router';
import { BinaryDrop } from '#components/binary-drop.tsx';
import { DeployCta } from '#components/deploy-cta.tsx';
import { Explore } from '#components/explore.tsx';
import { Hero } from '#components/hero.tsx';
import { OpenSource } from '#components/open-source.tsx';
import { Pricing } from '#components/pricing.tsx';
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
    <main className="homepage">
      <div className="mx-auto max-w-[88rem] px-5 sm:px-10 lg:px-16">
        <Hero />
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center px-6">
        <section id="make-an-app" className="w-full scroll-mt-6 border-border/60 border-t py-16">
          <div className="mx-auto flex max-w-xl flex-col items-center gap-6">
            <h2 className="text-center font-semibold text-3xl tracking-tight">
              Make your first app
            </h2>
            <TryItOut />
            <BinaryDrop />
          </div>
        </section>
        <WhatItActuallyNeeds />
        <WhatYourAppGets />
        <Pricing />
        <OpenSource />
        <Explore />
        <DeployCta />
      </div>
    </main>
  );
}
