import { PRICING_PLANS } from '@repo/global-constants';
import { usePricingView } from '#lib/hooks/use-pricing.ts';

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
      <ul className="grid gap-8 md:grid-cols-3">
        {PRICING_PLANS.map(({ name, monthlyUsd, apps, alwaysOn }) => (
          <li key={name} className="flex flex-col gap-3 border-border/60 border-t pt-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-medium text-lg">{name}</h3>
              <span className="text-muted-foreground text-sm">
                <span className="font-semibold text-2xl text-primary">${monthlyUsd}</span>/month
              </span>
            </div>
            <p className="text-muted-foreground text-sm">
              {apps}
              {alwaysOn > 0 && (
                <>
                  <br />
                  {alwaysOn} always-on {alwaysOn === 1 ? 'app' : 'apps'} included
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
      <p className="text-pretty text-muted-foreground text-sm">
        Paid plans include custom domains. Add-ons cost $1/month each.
      </p>
    </section>
  );
}
