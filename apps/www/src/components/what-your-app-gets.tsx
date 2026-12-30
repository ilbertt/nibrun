import { PROVIDERS } from '@repo/ui/lib/providers';
import { ArrowLeftRightIcon, GlobeIcon, HardDriveIcon, PackageIcon } from 'lucide-react';
import type { ReactNode } from 'react';

const providerList = new Intl.ListFormat('en-US', { type: 'disjunction' }).format(
  PROVIDERS.map(({ name }) => name),
);

const OFFERINGS: { icon: typeof GlobeIcon; name: string; detail: ReactNode }[] = [
  {
    icon: ArrowLeftRightIcon,
    name: 'No lock-in',
    detail: `${providerList}. Switch whenever you want.`,
  },
  {
    icon: GlobeIcon,
    name: 'A live link',
    detail: 'An HTTPS URL as soon as the app is up.',
  },
  {
    icon: HardDriveIcon,
    name: 'A real database',
    detail: 'Your data and files stay through every update.',
  },
  {
    icon: PackageIcon,
    name: 'A way out',
    detail: 'One export of the whole app, anytime.',
  },
];

export function WhatYourAppGets() {
  return (
    <section className="flex w-full flex-col gap-10 border-border/60 border-t py-16 sm:py-20">
      <h2 className="max-w-2xl font-semibold text-2xl tracking-tight sm:text-3xl">
        What you walk away with.
      </h2>
      <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {OFFERINGS.map(({ icon: Icon, name, detail }) => (
          <li key={name} className="flex flex-col gap-2 border-border/60 border-t pt-4">
            <span className="flex items-center gap-2 font-medium">
              <Icon className="size-4 text-primary" />
              {name}
            </span>
            <span className="text-pretty text-muted-foreground text-sm">{detail}</span>
          </li>
        ))}
      </ul>
      <p className="max-w-3xl text-pretty text-muted-foreground text-sm">
        <span className="text-foreground">Under the hood.</span> Each app runs in its own
        Firecracker microVM, from a single binary or a public container image. A persistent{' '}
        <code className="text-foreground">data/</code> volume holds SQLite and files. A sleeping app
        wakes in about 120 ms after five minutes idle. Apps and storage are in Frankfurt (AWS
        eu-central-1). HTTPS goes through Cloudflare.
      </p>
    </section>
  );
}
