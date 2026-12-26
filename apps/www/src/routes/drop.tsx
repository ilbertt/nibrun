import { PageBackdrop } from '@repo/ui/custom/page-backdrop';
import { createFileRoute } from '@tanstack/react-router';
import { BinaryDrop } from '#components/binary-drop.tsx';
import { SiteHeader } from '#components/site-header.tsx';
import { pageHead } from '#lib/page-head.ts';
import { pageTitle } from '#lib/page-title.ts';

const DROP_TITLE = 'Drop your self-contained single binary app here';
const DROP_DESCRIPTION = 'Get it online in less than 5 seconds';

export const Route = createFileRoute('/drop')({
  head: () =>
    pageHead({
      path: '/drop',
      title: pageTitle('Drag & drop'),
      description: `${DROP_TITLE}. ${DROP_DESCRIPTION}.`,
    }),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <>
      <PageBackdrop />
      <main className="mx-auto flex w-full max-w-3xl flex-col px-6">
        <SiteHeader spacing="roomy" />
        <section className="mx-auto flex w-full max-w-xl flex-col items-center gap-8 pb-24 text-center">
          <div className="flex flex-col gap-4">
            <h1 className="text-balance font-semibold text-4xl tracking-tight sm:text-5xl">
              {DROP_TITLE}
            </h1>
            <p className="text-pretty text-lg text-muted-foreground">{DROP_DESCRIPTION}</p>
          </div>
          <BinaryDrop />
        </section>
      </main>
    </>
  );
}
