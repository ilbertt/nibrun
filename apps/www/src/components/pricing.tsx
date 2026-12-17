import { ADD_ON_MONTHLY_USD, PRICING_PLANS } from '@repo/global-constants';
import { CheckIcon, HardDriveIcon, MemoryStickIcon, MinusIcon, ZapIcon } from 'lucide-react';
import { usePricingView } from '#lib/hooks/use-pricing.ts';

const FEATURES = [
  { label: 'Total apps', key: 'apps' },
  { label: 'Awake at once', key: 'awake' },
  { label: 'Always-on apps', key: 'alwaysOn' },
] as const;

const ADD_ONS = [
  { label: '+1 always-on app', icon: ZapIcon },
  { label: '+256 MB RAM', icon: MemoryStickIcon },
  { label: '+8 GB storage', icon: HardDriveIcon },
];

export function Pricing() {
  const headingRef = usePricingView();

  return (
    <section id="pricing" className="w-full border-border/60 border-t py-16 sm:py-20">
      <table className="w-full table-fixed text-center text-sm tabular-nums sm:text-base [&_tbody_th]:text-left [&_tbody_th]:font-normal [&_tbody_tr]:border-foreground/15 [&_tbody_tr]:border-t">
        <caption className="sr-only">Monthly plans and add-ons</caption>
        <thead>
          <tr className="border-border/60 border-b align-bottom">
            <td className="w-[36%] pb-5 text-left sm:w-[31%]">
              <h2 ref={headingRef} className="font-semibold text-2xl tracking-tight sm:text-3xl">
                Pricing
              </h2>
              <span className="text-muted-foreground text-sm">Per month</span>
            </td>
            {PRICING_PLANS.map(({ name, monthlyUsd }) => (
              <th key={name} scope="col" className="pb-5 text-center font-medium sm:text-lg">
                {name}
                <span className="mt-1 block font-semibold text-3xl tracking-tight sm:text-4xl lg:text-5xl">
                  ${monthlyUsd}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_th]:py-3 [&_th]:pr-1">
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
        <tbody>
          <tr>
            <th scope="rowgroup" colSpan={PRICING_PLANS.length + 1} className="pt-8 pb-3">
              <span className="font-semibold text-lg">Add-ons</span>
              <span className="ml-3 text-muted-foreground text-sm">Per app, per month</span>
            </th>
          </tr>
          {ADD_ONS.map(({ label, icon: Icon }) => (
            <tr key={label}>
              <th scope="row" className="py-3">
                <span className="flex items-center gap-2">
                  <Icon aria-hidden="true" className="hidden size-4 text-primary sm:block" />
                  {label}
                </span>
              </th>
              {PRICING_PLANS.map(({ name }) => (
                <td key={name} className="font-medium">
                  ${ADD_ON_MONTHLY_USD}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
