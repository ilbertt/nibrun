import { ADD_ON_MONTHLY_USD, PRICING_PLANS } from '@repo/global-constants';
import { CheckIcon, MinusIcon } from 'lucide-react';
import { usePricingView } from '#lib/hooks/use-pricing.ts';

const FEATURES = [
  { label: 'Total apps', key: 'apps' },
  { label: 'Awake at once', key: 'awake' },
  { label: 'Always-on apps', key: 'alwaysOn' },
] as const;

const ADD_ONS = ['Extra always-on app', 'Extra 256 MB RAM per app', 'Extra 8 GB storage per app'];

export function Pricing() {
  const headingRef = usePricingView();

  return (
    <section
      id="pricing"
      className="flex w-full flex-col gap-10 border-border/60 border-t py-16 sm:py-20"
    >
      <table className="w-full table-fixed text-center text-sm tabular-nums sm:text-base">
        <caption className="sr-only">Monthly plan comparison</caption>
        <thead>
          <tr className="border-border/60 border-b">
            <td className="w-[34%] pb-6 text-left sm:w-1/4">
              <h2 ref={headingRef} className="font-semibold text-xl tracking-tight sm:text-3xl">
                Pricing
              </h2>
            </td>
            {PRICING_PLANS.map(({ name, monthlyUsd }) => (
              <th key={name} scope="col" className="pb-6 font-medium sm:text-lg">
                {name}
                <span className="mt-2 block font-semibold text-3xl tracking-tight sm:text-4xl lg:text-5xl">
                  ${monthlyUsd}
                </span>
                <span className="block font-normal text-muted-foreground text-xs sm:text-sm">
                  /month
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-foreground/15 [&_th]:py-3 [&_th]:pr-1 [&_th]:text-left [&_th]:font-normal">
          {FEATURES.map(({ label, key }) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              {PRICING_PLANS.map((plan) => (
                <td key={plan.name}>
                  {plan[key] === 'Unlimited' ? (
                    <>
                      <span className="max-[400px]:sr-only">{plan[key]}</span>
                      <span aria-hidden="true" className="text-2xl min-[400px]:hidden">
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
                <span className="sr-only">{customDomains ? 'Included' : 'Not included'}</span>
                {customDomains ? (
                  <CheckIcon aria-hidden="true" className="mx-auto size-5 text-primary" />
                ) : (
                  <MinusIcon aria-hidden="true" className="mx-auto size-4 text-muted-foreground" />
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <div className="grid gap-5 border-border/60 border-t pt-6 sm:grid-cols-4 sm:gap-0">
        <h3 className="font-semibold text-lg">Add-ons</h3>
        <dl className="grid gap-3 text-sm sm:col-span-3 sm:text-base">
          {ADD_ONS.map((name) => (
            <div key={name} className="flex items-baseline justify-between gap-2">
              <dt>{name}</dt>
              <dd className="whitespace-nowrap text-muted-foreground text-sm">
                <span className="font-semibold text-foreground">${ADD_ON_MONTHLY_USD}</span>/month
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
