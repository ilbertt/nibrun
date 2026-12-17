import { ADD_ON_MONTHLY_USD, PRICING_PLANS } from '@repo/global-constants';
import { CheckIcon, HardDriveIcon, MemoryStickIcon, MinusIcon, ZapIcon } from 'lucide-react';
import { usePricingView } from '#lib/hooks/use-pricing.ts';

const FEATURES = [
  { label: 'Apps', key: 'apps' },
  { label: 'Awake at once', key: 'awake' },
  { label: 'Always-on apps', key: 'alwaysOn' },
] as const;

const ADD_ONS = [
  { name: 'One more always-on app', icon: ZapIcon },
  { name: '+256 MB RAM per app', icon: MemoryStickIcon },
  { name: '+8 GB storage per app', icon: HardDriveIcon },
];

export function Pricing() {
  const headingRef = usePricingView();

  return (
    <section id="pricing" className="w-full border-border/60 border-t py-16 sm:py-20">
      <h2
        ref={headingRef}
        id="pricing-title"
        className="mb-8 font-semibold text-2xl tracking-tight sm:text-3xl"
      >
        Pricing
      </h2>
      <div className="panel-face rounded-4xl border border-border/30 bg-card px-3 pb-2 sm:px-8 sm:pb-4">
        <table aria-labelledby="pricing-title" className="w-full text-center text-sm sm:text-base">
          <thead>
            <tr>
              <th scope="col" className="text-left font-medium text-muted-foreground">
                <span className="hidden sm:inline">Monthly plans</span>
                <span className="sm:hidden">Plans</span>
              </th>
              {PRICING_PLANS.map(({ name, monthlyUsd }) => (
                <th key={name} scope="col" className="w-[23%] py-6 font-medium sm:py-9">
                  <span className="block text-base sm:text-xl">{name}</span>
                  <span className="mt-2 flex flex-col items-center justify-center gap-1 sm:flex-row sm:items-baseline sm:gap-2">
                    <span className="font-bold text-3xl tracking-tight sm:text-5xl lg:text-6xl min-[360px]:text-4xl">
                      <span className="mr-0.5 align-top font-medium text-[0.65em] leading-[1.4]">
                        $
                      </span>
                      {monthlyUsd}
                    </span>
                    <span className="font-normal text-muted-foreground text-xs sm:text-sm">
                      /month
                    </span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-medium tabular-nums [&_th]:py-4 [&_th]:text-left [&_th]:font-normal [&_tr]:border-foreground/10 [&_tr]:border-t">
            {FEATURES.map(({ label, key }) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                {PRICING_PLANS.map((plan) => (
                  <td key={plan.name}>
                    {plan[key] === 'Unlimited' ? (
                      <>
                        <span className="max-[380px]:sr-only">{plan[key]}</span>
                        <span aria-hidden="true" className="text-2xl min-[380px]:hidden">
                          ∞
                        </span>
                      </>
                    ) : (
                      plan[key]
                    )}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">Custom domains</th>
              {PRICING_PLANS.map(({ name, customDomains }) => (
                <td key={name}>
                  <span className="sr-only">{customDomains ? 'Yes' : 'No'}</span>
                  {customDomains ? (
                    <CheckIcon aria-hidden="true" className="mx-auto size-5 text-primary" />
                  ) : (
                    <MinusIcon
                      aria-hidden="true"
                      className="mx-auto size-4 text-muted-foreground"
                    />
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <h3 className="mt-10 mb-5 font-semibold text-xl">Add-ons</h3>
      <dl className="grid gap-4 md:grid-cols-3 md:gap-8">
        {ADD_ONS.map(({ name, icon: Icon }) => (
          <div
            key={name}
            className="flex items-center justify-between gap-2 md:flex-col md:items-start"
          >
            <dt className="flex items-center gap-2 text-sm sm:text-base">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
              {name}
            </dt>
            <dd className="whitespace-nowrap text-muted-foreground text-sm md:pl-6">
              <span className="font-semibold text-foreground text-lg">${ADD_ON_MONTHLY_USD}</span>
              /month
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
