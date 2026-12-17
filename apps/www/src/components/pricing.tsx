import { ADD_ON_MONTHLY_USD, PRICING_PLANS } from '@repo/global-constants';
import { usePricingView } from '#lib/hooks/use-pricing.ts';

const FEATURES = [
  { label: 'Apps', key: 'apps' },
  { label: 'Awake at once', key: 'awake' },
  { label: 'Always-on apps', key: 'alwaysOn' },
  { label: 'Custom domains', key: 'customDomains' },
] as const;

const ADD_ONS = ['Extra always-on app', 'Extra 256 MB RAM per app', 'Extra 8 GB storage per app'];

export function Pricing() {
  const headingRef = usePricingView();

  return (
    <section
      id="pricing"
      className="flex w-full flex-col gap-10 border-border/60 border-t py-16 sm:py-20"
    >
      <h2 ref={headingRef} className="font-semibold text-2xl tracking-tight sm:text-3xl">
        Pricing
      </h2>
      <table className="w-full text-center text-sm tabular-nums sm:text-base">
        <thead>
          <tr className="border-border/60 border-b">
            <th scope="col" className="pb-3 text-left font-medium">
              Plan
            </th>
            {PRICING_PLANS.map(({ name }) => (
              <th key={name} scope="col" className="w-1/5 pb-3 font-semibold">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          <tr>
            <th scope="row" className="py-3 text-left font-medium">
              Monthly price
            </th>
            {PRICING_PLANS.map(({ name, monthlyUsd }) => (
              <td key={name} className="font-semibold text-lg text-primary sm:text-2xl">
                ${monthlyUsd}
              </td>
            ))}
          </tr>
          {FEATURES.map(({ label, key }) => (
            <tr key={key}>
              <th scope="row" className="py-3 pr-2 text-left font-normal text-muted-foreground">
                {label}
              </th>
              {PRICING_PLANS.map((plan) => (
                <td key={plan.name} className="px-1">
                  {key === 'customDomains' ? (plan.customDomains ? 'Yes' : 'No') : plan[key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <table className="w-full text-left text-sm sm:text-base">
        <thead>
          <tr className="border-border/60 border-b">
            <th scope="col" className="pb-3 font-semibold">
              Add-ons
            </th>
            <th scope="col" className="pb-3 text-right font-medium">
              Price
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {ADD_ONS.map((name) => (
            <tr key={name}>
              <th scope="row" className="py-3 text-left font-normal text-muted-foreground">
                {name}
              </th>
              <td className="whitespace-nowrap pl-2 text-right font-medium">
                ${ADD_ON_MONTHLY_USD}/month
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
