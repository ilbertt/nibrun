import { GITHUB_REPO_URL, PRODUCT_NAME, WWW_SITE } from '@repo/global-constants';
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

const organizationId = `${WWW_SITE.url}/#organization`;

export const Route = createFileRoute('/')({
  head: () =>
    pageHead({
      path: '/',
      title: WWW_SITE.title,
      description: WWW_SITE.description,
      structuredData: [
        {
          '@type': 'Organization',
          '@id': organizationId,
          name: PRODUCT_NAME,
          url: WWW_SITE.url,
          logo: `${WWW_SITE.url}/favicon.svg`,
          sameAs: [GITHUB_REPO_URL],
        },
        {
          '@type': 'WebApplication',
          name: PRODUCT_NAME,
          description: WWW_SITE.description,
          url: WWW_SITE.url,
          applicationCategory: 'DeveloperApplication',
          publisher: { '@id': organizationId },
        },
      ],
    }),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <>
      <PageBackdrop />
      <main className="mx-auto flex w-full max-w-5xl flex-col items-center px-6">
        <SiteHeader spacing="roomy" />
        <section className="w-full max-w-xl pt-6 pb-16 sm:pt-32 sm:pb-48">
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
