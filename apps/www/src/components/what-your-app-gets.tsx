import { CpuIcon, GlobeIcon, HardDriveIcon, PackageIcon } from 'lucide-react';
import type { ReactNode } from 'react';

const OFFERINGS: { icon: typeof CpuIcon; name: string; detail: ReactNode }[] = [
  {
    icon: CpuIcon,
    name: 'A machine',
    detail: 'A Firecracker microVM of its own. Nothing else runs in it.',
  },
  {
    icon: HardDriveIcon,
    name: 'A disk',
    detail: (
      <>
        <code className="text-foreground">data/</code> is yours, and it survives every redeploy.
      </>
    ),
  },
  { icon: GlobeIcon, name: 'A URL', detail: 'An HTTPS subdomain, the moment it boots.' },
  {
    icon: PackageIcon,
    name: 'A way out',
    detail: (
      <>
        One export: the binary, the disk, its <code className="text-foreground">.env</code> and{' '}
        <code className="text-foreground">crontab</code> when it has cron jobs.
      </>
    ),
  },
];

export function WhatYourAppGets() {
  return (
    <section className="flex w-full flex-col gap-10 border-border/60 border-t py-16 sm:py-20">
      <h2 className="max-w-2xl font-semibold text-2xl tracking-tight sm:text-3xl">
        What your app gets on nibrun.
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
      <p className="text-pretty text-sm">
        <span className="font-semibold text-2xl text-foreground tracking-tight">~120 ms</span>{' '}
        <span className="text-muted-foreground">
          to wake a sleeping app. It sleeps after five minutes without a request.
        </span>
      </p>
      <p className="text-pretty text-muted-foreground text-sm">
        A binary or a public image is enough. Apps and persistent storage are hosted in Frankfurt,
        Germany (AWS eu-central-1). HTTPS requests pass through Cloudflare&apos;s global network.
      </p>
    </section>
  );
}
