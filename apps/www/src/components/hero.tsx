import { PRODUCT_NAME, WWW_SITE } from '@repo/global-constants';
import { Button } from '@repo/ui/components/button';
import { GithubRepoLink } from '@repo/ui/custom/github-repo-link';
import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, ArrowUpRightIcon } from 'lucide-react';
import { PotluckExample } from '#components/potluck-example.tsx';

export function Hero() {
  return (
    <>
      <header className="flex items-center justify-between gap-4 py-6 md:py-9">
        <Link
          to="/"
          className="flex items-center gap-2 font-bold text-3xl tracking-[-0.075em] sm:text-4xl"
        >
          <span
            aria-hidden="true"
            className="grid size-8 place-items-center rounded-xl bg-accent font-black text-[1.65rem] text-accent-foreground leading-none sm:size-10"
          >
            n
          </span>
          {PRODUCT_NAME}
        </Link>
        <nav
          aria-label="Main navigation"
          className="flex items-center gap-5 font-semibold sm:gap-9"
        >
          <Link to="/apps" search={{ category: undefined }} className="hover:underline">
            Examples
          </Link>
          <GithubRepoLink className="flex items-center gap-1 hover:underline">
            GitHub <ArrowUpRightIcon aria-hidden="true" className="size-4" />
          </GithubRepoLink>
        </nav>
      </header>
      <section
        aria-labelledby="homepage-heading"
        className="grid min-h-[calc(94svh-6rem)] content-center items-center gap-10 pt-8 pb-16 md:grid-cols-[1.12fr_1fr] md:gap-12 md:pt-6 lg:gap-16"
      >
        <div>
          <h1
            id="homepage-heading"
            className="font-bold text-[clamp(3.4rem,7.8vw,7.6rem)] leading-[0.94] tracking-[-0.084em]"
          >
            That should
            <br />
            be an app<span className="text-accent">.</span>
          </h1>
          <p className="mt-6 max-w-[29ch] text-pretty text-xl leading-tight tracking-tight sm:text-2xl lg:text-3xl">
            {WWW_SITE.description}
          </p>
          <Button
            render={<a href="#make-an-app" />}
            className="mt-7 h-12 gap-3 rounded-xl px-5 font-semibold text-base [--key-throw:1px]"
          >
            Make your first app <ArrowRightIcon aria-hidden="true" />
          </Button>
        </div>
        <PotluckExample />
      </section>
    </>
  );
}
