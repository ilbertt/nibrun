import { ADD_ON_MONTHLY_USD, PRICING_PLANS } from '@repo/global-constants';
import { CheckIcon, MinusIcon } from 'lucide-react';
import { usePricingView } from '#lib/hooks/use-pricing.ts';

const FEATURES = [
  { label: 'Apps', key: 'apps' },
  { label: 'Awake at once', key: 'awake' },
  { label: 'Always-on apps', key: 'alwaysOn' },
] as const;

const ADD_ONS = ['Extra always-on app', '+256 MB RAM per app', '+8 GB storage per app'];

export function Pricing() {
  const headingRef = usePricingView();

  return (
    <section
      id="pricing"
      className="flex w-full flex-col gap-10 border-border/60 border-t py-16 sm:py-20"
    >
      <h2 ref={headingRef} className="font-semibold text-2xl tracking-tight sm:text-3xl">
        One app, free forever.
      </h2>
      <div className="sm:-mx-4">
        <table
          aria-label="Monthly pricing"
          className="w-full text-center text-sm sm:table-fixed sm:text-left sm:text-base sm:[&_td]:px-4 sm:[&_th]:px-4"
        >
          <thead>
            <tr className="align-top">
              <th scope="col" className="text-left font-medium">
                <span className="block border-border/60 border-t pt-4">Pricing</span>
              </th>
              {PRICING_PLANS.map(({ name, monthlyUsd }) => (
                <th scope="col" key={name} className="w-[23%] pb-5 font-medium sm:w-1/4">
                  <span className="block border-border/60 border-t pt-4">{name}</span>
                  <span className="mt-2 block font-semibold text-4xl tracking-tight max-[360px]:text-3xl lg:text-5xl">
                    ${monthlyUsd}
                    <span className="block font-normal text-muted-foreground text-xs tracking-normal sm:ml-1 sm:inline sm:text-sm">
                      /month
                    </span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums [&_th]:py-2 [&_th]:text-left [&_th]:font-normal [&_th]:text-muted-foreground">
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
                    <CheckIcon aria-hidden="true" className="size-5 text-primary max-sm:mx-auto" />
                  ) : (
                    <MinusIcon
                      aria-hidden="true"
                      className="size-4 text-muted-foreground max-sm:mx-auto"
                    />
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 border-border/60 border-t pt-4 md:grid-cols-4 md:gap-8">
        <h3 className="font-medium">Add-ons</h3>
        {ADD_ONS.map((name) => (
          <p key={name} className="flex justify-between gap-2 text-sm md:flex-col">
            <span>{name}</span>
            <span className="whitespace-nowrap text-muted-foreground">
              <span className="font-medium text-foreground">${ADD_ON_MONTHLY_USD}</span>/month
            </span>
          </p>
        ))}
      </div>
    </section>
  );
}
